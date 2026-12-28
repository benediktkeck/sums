import type { Balance, Interval, Plan } from "../model/schema";
import { INTERVAL_DIVISOR, monthlyEquivalent, type CalcResult } from "./calculate";
import { addDays, addMonths, daysBetween, daysInMonthOf, nextDueDate, weekdayIndex, type Ymd } from "./schedule";

/**
 * Day-by-day balance of the current account. Every payment goes through this
 * one account, including money set aside for yearly bills. Payments with a date
 * count on that day; costs without one (variable costs, undated payments) are
 * booked once a week, on Monday for the days up to Sunday. Money coming in without
 * a date is left out until it gets one: spread over the weeks it would hide the
 * everyday costs. So the balance only changes on days that show a booking, and it
 * never looks higher than it is.
 */

/** What a payment belongs to; `allowance` and `surplus` are calculated, the rest are plan entries. */
export type PaymentRef =
  | { entity: "income" | "expense" | "savings"; id: string }
  | { entity: "allowance" | "surplus" };

export type PaymentKind = "income" | "fixed" | "savings";

export type Payment = {
  key: string;
  ref: PaymentRef;
  name: string;
  kind: PaymentKind;
  /** Signed: money coming in is positive. */
  amount: number;
  interval: Interval;
  dueDate: Ymd | null;
};

/** A one-off booking to try out. Not part of the plan. */
export type Trial = { id: string; name: string; amount: number; date: Ymd };

export type CalendarEvent = {
  key: string;
  name: string;
  kind: PaymentKind | "trial" | "everyday";
  amount: number;
  interval: Interval | null;
};

/** Key of the weekly booking for everything without a date. */
export const EVERYDAY = "everyday";

export type CalendarDay = {
  date: Ymd;
  events: CalendarEvent[];
  /** Balance at the end of the day; null before today or while no balance is known. */
  balance: number | null;
  /** Part of the balance that is meant for coming non-monthly bills. */
  reserved: number;
};

export function paymentKey(ref: PaymentRef): string {
  return "id" in ref ? `${ref.entity}:${ref.id}` : ref.entity;
}

/** All payments that count right now (after scenarios), including pocket money and surplus. */
export function payments(plan: Plan, result: CalcResult): Payment[] {
  const out: Payment[] = [];
  const add = (ref: PaymentRef, name: string, kind: PaymentKind, amount: number, interval: Interval, dueDate: Ymd | null) => {
    if (Math.abs(amount) >= 0.005) out.push({ key: paymentKey(ref), ref, name, kind, amount, interval, dueDate });
  };
  const eff = result.effective;
  for (const i of eff.incomes) add({ entity: "income", id: i.id }, i.label, "income", result.income.items[i.id] ?? 0, "monthly", i.dueDate);
  for (const e of eff.expenses) {
    if (result.expenses[e.id]?.status.active) add({ entity: "expense", id: e.id }, e.name, "fixed", -e.amount, e.interval, e.dueDate);
  }
  for (const s of eff.savings) add({ entity: "savings", id: s.id }, s.name, "savings", -(result.savings.items[s.id] ?? 0), "monthly", s.dueDate);
  add({ entity: "allowance" }, "Taschengeld", "savings", -result.allowance.total, "monthly", plan.settings.allowanceDate);
  add({ entity: "surplus" }, "Überschuss", "savings", -result.surplus, "monthly", plan.settings.surplusDate);
  return out;
}

/** Costs without a date, which the weekly booking covers. */
export function undatedCosts(list: Payment[]): Payment[] {
  return list.filter((p) => !p.dueDate && p.amount < 0);
}

/** Money coming in without a date. It is missing from the balance. */
export function undatedIncome(list: Payment[]): Payment[] {
  return list.filter((p) => !p.dueDate && p.amount > 0);
}

/** Sets or clears the date of a payment in a plan draft. */
export function setPaymentDate(draft: Plan, ref: PaymentRef, date: Ymd | null): void {
  switch (ref.entity) {
    case "income":
      draft.incomes = draft.incomes.map((i) => (i.id === ref.id ? { ...i, dueDate: date } : i));
      return;
    case "expense":
      draft.expenses = draft.expenses.map((e) => (e.id === ref.id ? { ...e, dueDate: date } : e));
      return;
    case "savings":
      draft.savings = draft.savings.map((s) => (s.id === ref.id ? { ...s, dueDate: date } : s));
      return;
    case "allowance":
      draft.settings = { ...draft.settings, allowanceDate: date };
      return;
    case "surplus":
      draft.settings = { ...draft.settings, surplusDate: date };
      return;
  }
}

/** The next `count` dates of a payment, strictly after `after`. */
export function nextDates(payment: Pick<Payment, "dueDate" | "interval">, after: Ymd, count: number): Ymd[] {
  const out: Ymd[] = [];
  let date = nextDueDate(payment, addDays(after, 1));
  while (date && out.length < count) {
    out.push(date);
    date = nextDueDate(payment, addDays(date, 1));
  }
  return out;
}

export type CalendarInput = {
  payments: Payment[];
  /** Variable costs per month (positive). */
  variable: number;
  trials: Trial[];
  balance: Balance | null;
  today: Ymd;
  from: Ymd;
  to: Ymd;
};

export type Calendar = {
  days: CalendarDay[];
  /** Today's balance by plan, without trial bookings; null while no balance is known. */
  todayBalance: number | null;
};

/**
 * The entered balance is the end of its day; every later day adds its payments.
 * An older balance is carried forward by plan up to today, with everyday costs
 * counted day by day, because it stands for the real account. From tomorrow on
 * they are weekly bookings; the first one covers the rest of the current week.
 */
export function buildCalendar({ payments: list, variable, trials, balance, today, from, to }: CalendarInput): Calendar {
  const dated = list.filter((p) => p.dueDate);
  const spread = undatedCosts(list).reduce((sum, p) => sum + monthlyEquivalent(p.amount, p.interval), 0) - variable;
  const start = balance && balance.date < from ? balance.date : from;

  const byDate = new Map<Ymd, CalendarEvent[]>();
  const put = (date: Ymd, event: CalendarEvent) => {
    const events = byDate.get(date);
    if (events) events.push(event);
    else byDate.set(date, [event]);
  };
  for (const p of dated) {
    for (let date = nextDueDate(p, start)!; date <= to; date = nextDueDate(p, addDays(date, 1))!) {
      put(date, { key: p.key, name: p.name, kind: p.kind, amount: p.amount, interval: p.interval });
    }
  }
  for (const t of trials) put(t.date, { key: t.id, name: t.name, kind: "trial", amount: t.amount, interval: null });
  for (const events of byDate.values()) {
    events.sort((a, b) => Number(b.kind === "trial") - Number(a.kind === "trial") || Math.abs(b.amount) - Math.abs(a.amount));
  }

  // Last day whose balance is known rather than forecast.
  const anchor = balance && balance.date > today ? balance.date : today;
  const daily = (date: Ymd) => spread / daysInMonthOf(date);
  for (let date = addDays(anchor, 1); date <= to; date = addDays(date, 7 - weekdayIndex(date))) {
    let amount = 0;
    for (let i = weekdayIndex(date); i < 7; i++) amount += daily(addDays(date, i - weekdayIndex(date)));
    // After the sort above: the weekly booking always comes last.
    if (Math.abs(amount) >= 0.005) put(date, { key: EVERYDAY, name: "Alltag", kind: "everyday", amount, interval: null });
  }

  const reserves = dated.filter((p) => p.interval !== "monthly" && p.amount < 0).map((p) => reserveFor(p, from));
  const days: CalendarDay[] = [];
  let planned = balance?.amount ?? null;
  let tried = 0;
  let todayBalance: number | null = null;
  for (let date = start; date <= to; date = addDays(date, 1)) {
    const events = byDate.get(date) ?? [];
    if (planned !== null && date > balance!.date) {
      if (date <= anchor) planned += daily(date);
      for (const e of events) if (e.kind !== "trial") planned += e.amount;
    }
    if (date >= today) for (const e of events) if (e.kind === "trial") tried += e.amount;
    if (date === today) todayBalance = planned;
    if (date < from) continue;
    days.push({
      date,
      events,
      balance: planned !== null && date >= anchor ? planned + tried : null,
      reserved: reserves.reduce((sum, r) => sum + r(date), 0),
    });
  }
  return { days, todayBalance };
}

/**
 * Money that should be set aside for one non-monthly bill: it grows by the same
 * amount every day from one payment to the next. Call with ascending dates.
 */
function reserveFor(payment: Payment, from: Ymd): (date: Ymd) => number {
  const step = INTERVAL_DIVISOR[payment.interval];
  let next = nextDueDate(payment, addDays(from, 1))!;
  let last = nextDueDate(payment, addDays(addMonths(next, -step), -3))!;
  return (date) => {
    if (date >= next) {
      last = next;
      next = nextDueDate(payment, addDays(date, 1))!;
    }
    return (-payment.amount * daysBetween(last, date)) / daysBetween(last, next);
  };
}

export type DayTone = "" | "warn" | "bad";

/** `bad`: the account is overdrawn; `warn`: money meant for coming bills is being spent. */
export function dayTone(day: Pick<CalendarDay, "balance" | "reserved">): DayTone {
  if (day.balance === null) return "";
  if (day.balance < -0.005) return "bad";
  return day.balance - day.reserved < -0.005 ? "warn" : "";
}

/** The first day with the lowest balance. */
export function lowestDay(days: CalendarDay[]): (CalendarDay & { balance: number }) | null {
  let low: (CalendarDay & { balance: number }) | null = null;
  for (const d of days) if (d.balance !== null && (!low || d.balance < low.balance - 0.005)) low = { ...d, balance: d.balance };
  return low;
}
