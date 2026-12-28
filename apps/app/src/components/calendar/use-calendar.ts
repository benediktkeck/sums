"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatEur } from "@sums/core/format";
import { buildCalendar, EVERYDAY, payments, paymentKey, setPaymentDate, type CalendarEvent, type Payment, type Trial } from "@sums/core/engine/calendar";
import { addDays, addMonths, type Ymd } from "@sums/core/engine/schedule";
import { usePlan } from "../plan-provider";
import { SOFT_POS } from "../summary";
import { visibleWeeks, type Group } from "./day-lines";
import { dayMonth, monthStart, rhythm } from "./labels";

/** Trial bookings are kept per browser, outside the plan. */
const TRIALS_KEY = "sums:trials";

function isTrial(t: unknown): t is Trial {
  const x = t as Trial | null;
  return !!x && typeof x.id === "string" && typeof x.name === "string" && Number.isFinite(x.amount) && /^\d{4}-\d{2}-\d{2}$/.test(x.date);
}

function readTrials(today: Ymd): Trial[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(TRIALS_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter(isTrial).filter((t) => t.date >= today) : [];
  } catch {
    return [];
  }
}

/** Bookings that aren't fixed costs form a group of their own. */
const KIND_GROUPS: Record<CalendarEvent["kind"], Group> = {
  income: { key: "income", name: "Einkommen", color: "var(--pos)" },
  fixed: { key: "fixed", name: "Ohne Kategorie", color: "var(--s-fixed)" },
  savings: { key: "savings", name: "Rücklagen", color: "var(--sav)" },
  trial: { key: "trial", name: "Test", color: "var(--c4)" },
  everyday: { key: EVERYDAY, name: "Alltag", color: "var(--s-var)" },
};

/** Months shown in the curve. */
export type Range = 3 | 12;

export type OpenDialog = { type: "payment"; key: string } | { type: "everyday" } | { type: "dates" } | { type: "trial"; id?: string; date: Ymd };

/** State and actions of the calendar page. Only mount in the browser: it reads local storage right away. */
export function useCalendar(today: Ymd) {
  const { plan, result, update, undo } = usePlan();
  const [trials, setTrialsState] = useState<Trial[]>(() => readTrials(today));
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [selection, setSelection] = useState<Ymd>(today);
  const [shownMonth, setShownMonth] = useState<Ymd>(monthStart(today));
  const [range, setRange] = useState<Range>(3);

  const first = monthStart(today);
  const last = addDays(addMonths(first, 13), -1);
  const list = useMemo(() => payments(plan, result), [plan, result]);
  const balance = plan.settings.balance;
  const { days, todayBalance } = useMemo(
    () => buildCalendar({ payments: list, variable: result.variable.total, trials, balance, today, from: first, to: last }),
    [list, result.variable.total, trials, balance, today, first, last],
  );

  // Same names and colours as elsewhere: fixed costs by category, pocket money and surplus like in the summary.
  const groups = useMemo(() => {
    const categories = new Map(plan.categories.map((c) => [c.id, { key: `category:${c.id}`, name: c.name, color: c.color }]));
    const out = new Map<string, Group>([
      ["allowance", { key: "allowance", name: "Taschengeld", color: SOFT_POS }],
      ["surplus", { key: "surplus", name: "Überschuss", color: "var(--brand)" }],
    ]);
    for (const e of plan.expenses) {
      const group = e.categoryId && categories.get(e.categoryId);
      if (group) out.set(paymentKey({ entity: "expense", id: e.id }), group);
    }
    return out;
  }, [plan.categories, plan.expenses]);

  // The page can stay open past midnight, so the day is clamped to the dates that exist now.
  const selected = selection < first ? today : selection > last ? last : selection;
  const month = shownMonth < first ? first : shownMonth > last ? monthStart(last) : shownMonth;
  const weeks = useMemo(() => visibleWeeks(month, today), [month, today]);
  /** One selected day drives month, list and curve. The month only changes when the day isn't on the page. */
  const select = (date: Ymd) => {
    setSelection(date);
    if (date < weeks[0][0] || date > weeks.at(-1)![6]) setShownMonth(monthStart(date));
  };
  /** Opens a month at its first day, the current one at today. */
  const goToMonth = (target: Ymd) => {
    setShownMonth(target);
    setSelection(target <= today ? today : target);
  };

  // The curve starts today and moves along once the shown month lies outside of it.
  const latest = addMonths(last, -range);
  const start = addMonths(today, range) < addMonths(month, 1) ? month : today;
  const from = start > latest ? (latest > today ? latest : today) : start;
  const end = addMonths(from, range);
  const to = end >= addDays(last, -3) ? last : end;

  const setTrials = (next: Trial[], message: string) => {
    const store = (value: Trial[]) => {
      setTrialsState(value);
      try {
        localStorage.setItem(TRIALS_KEY, JSON.stringify(value));
      } catch {
        /* storage full or blocked: the booking stays until the page is left */
      }
    };
    const before = trials;
    store(next);
    toast(message, { action: { label: "Rückgängig", onClick: () => store(before) } });
  };

  const setDate = (payment: Payment, date: Ymd | null, opts: { quiet?: boolean } = {}) => {
    if (date === payment.dueDate) return;
    const text = `${payment.name || "(ohne Namen)"}: ${rhythm({ ...payment, dueDate: date }, today)}`;
    update(
      (d) => {
        setPaymentDate(d, payment.ref, date);
        // A new date only changes what is ahead: pin today's balance, or an older one would be carried forward differently.
        if (balance && balance.date < today && todayBalance !== null) d.settings = { ...d.settings, balance: { amount: todayBalance, date: today } };
      },
      { summary: `Termin ${text}` },
    );
    if (!opts.quiet) toast(text, { action: { label: "Rückgängig", onClick: () => void undo() } });
  };

  /** Drops a payment (all its dates move along) or a trial booking on another day. */
  const moveTo = (key: string, date: Ymd) => {
    const trial = trials.find((t) => t.id === key);
    if (trial) {
      if (date < today || date === trial.date) return;
      setTrials(trials.map((t) => (t.id === key ? { ...t, date } : t)), `${trial.name} liegt jetzt am ${dayMonth(date)}`);
    } else {
      const payment = list.find((p) => p.key === key);
      if (payment) setDate(payment, date);
    }
    select(date);
  };

  /** `null` forgets the balance. */
  const setBalance = (amount: number | null) =>
    update((d) => void (d.settings = { ...d.settings, balance: amount === null ? null : { amount, date: today } }), {
      summary: amount === null ? "Kontostand entfernt" : `Kontostand ${formatEur(amount)}`,
    });

  return {
    today,
    first,
    last,
    days,
    payments: list,
    variable: result.variable.total,
    balance,
    todayBalance,
    trials,
    setTrials,
    setDate,
    moveTo,
    setBalance,
    dialog,
    setDialog,
    selected,
    day: days.find((d) => d.date === selected)!,
    month,
    weeks,
    goToMonth,
    select,
    range,
    setRange,
    from,
    to,
    groupOf: (event: Pick<CalendarEvent, "key" | "kind">): Group => groups.get(event.key) ?? KIND_GROUPS[event.kind],
    openEvent: (key: string, date: Ymd) => setDialog(key === EVERYDAY ? { type: "everyday" } : trials.some((t) => t.id === key) ? { type: "trial", id: key, date } : { type: "payment", key }),
  };
}

export type CalendarState = ReturnType<typeof useCalendar>;
