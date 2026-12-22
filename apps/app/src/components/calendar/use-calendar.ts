"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatEur } from "@sums/core/format";
import { buildCalendar, EVERYDAY, payments, paymentKey, setPaymentDate, type Payment, type Trial } from "@sums/core/engine/calendar";
import { addDays, addMonths, type Ymd } from "@sums/core/engine/schedule";
import { usePlan } from "../plan-provider";
import { SOFT_POS } from "../summary";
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

/** Months shown in the curve. */
export type Range = 3 | 12;

export type OpenDialog = { type: "payment"; key: string } | { type: "everyday" } | { type: "dates" } | { type: "trial"; id?: string; date: Ymd };

/** State and actions of the calendar page. Only mount in the browser: it reads local storage right away. */
export function useCalendar(today: Ymd) {
  const { plan, result, update, undo } = usePlan();
  const [trials, setTrialsState] = useState<Trial[]>(() => readTrials(today));
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [selection, setSelection] = useState<Ymd>(today);
  const [range, setRange] = useState<Range>(3);

  const first = monthStart(today);
  const last = addDays(addMonths(first, 13), -1);
  const list = useMemo(() => payments(plan, result), [plan, result]);
  const balance = plan.settings.balance;
  const { days, todayBalance } = useMemo(
    () => buildCalendar({ payments: list, variable: result.variable.total, trials, balance, today, from: first, to: last }),
    [list, result.variable.total, trials, balance, today, first, last],
  );

  const colors = useMemo(() => {
    const byCategory = new Map(plan.categories.map((c) => [c.id, c.color]));
    return new Map<string, string | undefined>([
      ["allowance", SOFT_POS],
      ["surplus", "var(--brand)"],
      ...plan.expenses.map((e) => [paymentKey({ entity: "expense", id: e.id }), e.categoryId ? byCategory.get(e.categoryId) : undefined] as const),
    ]);
  }, [plan.categories, plan.expenses]);

  // The page can stay open past midnight, so the day is clamped to the dates that exist now.
  const selected = selection < first ? today : selection > last ? last : selection;
  /** One selected day drives month, list and curve. */
  const month = monthStart(selected);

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
    setSelection(date);
  };

  const setBalance = (amount: number) =>
    update((d) => void (d.settings = { ...d.settings, balance: { amount, date: today } }), {
      summary: `Kontostand ${formatEur(amount)}`,
      coalesceKey: "settings:balance",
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
    select: setSelection,
    range,
    setRange,
    from,
    to,
    /** Same colours as elsewhere: fixed costs by category, pocket money and surplus like in the summary. */
    colorOf: (key: string) => colors.get(key),
    openEvent: (key: string, date: Ymd) => setDialog(key === EVERYDAY ? { type: "everyday" } : trials.some((t) => t.id === key) ? { type: "trial", id: key, date } : { type: "payment", key }),
  };
}

export type CalendarState = ReturnType<typeof useCalendar>;
