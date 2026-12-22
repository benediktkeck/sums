import type { Contract, Expense } from "../model/schema";
import { INTERVAL_DIVISOR } from "./calculate";

/**
 * Due dates and cancellation deadlines of fixed costs. Dates are plain
 * calendar days (`YYYY-MM-DD`), so string comparison orders them.
 */
export type Ymd = string;

/** How many days ahead the overview hint looks. */
export const UPCOMING_DAYS = 30;
/** A cancellation deadline this close counts as urgent. */
export const URGENT_DAYS = 14;

function parts(date: Ymd) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

const pad = (n: number, len = 2) => String(n).padStart(len, "0");
const ymd = (y: number, m: number, d: number): Ymd => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const utc = (date: Ymd) => {
  const { y, m, d } = parts(date);
  return Date.UTC(y, m - 1, d);
};

/** Number of days in the month of `date`. */
export function daysInMonthOf(date: Ymd): number {
  const { y, m } = parts(date);
  return daysInMonth(y, m);
}

/** Today in the viewer's time zone. */
export function todayYmd(now = new Date()): Ymd {
  return ymd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** Calendar months later (or earlier); a day that doesn't exist becomes the month's last day (31.01. + 1 → 28.02.). */
export function addMonths(date: Ymd, months: number): Ymd {
  const { y, m, d } = parts(date);
  const index = y * 12 + (m - 1) + months;
  const ny = Math.floor(index / 12);
  const nm = index - ny * 12 + 1;
  return ymd(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/** 0 = Monday */
export function weekdayIndex(date: Ymd): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function addDays(date: Ymd, days: number): Ymd {
  const t = new Date(utc(date) + days * 86_400_000);
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: Ymd, to: Ymd): number {
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/**
 * Next payment on or after today: the due date repeated with the interval, also
 * backwards, so a date further ahead never hides the payments before it. Each step
 * starts from the original day.
 */
export function nextDueDate(expense: Pick<Expense, "dueDate" | "interval">, today: Ymd): Ymd | null {
  const anchor = expense.dueDate;
  if (!anchor) return null;
  const step = INTERVAL_DIVISOR[expense.interval];
  const a = parts(anchor);
  const t = parts(today);
  let k = Math.floor(((t.y - a.y) * 12 + (t.m - a.m)) / step);
  let date = addMonths(anchor, k * step);
  while (date < today) date = addMonths(anchor, ++k * step);
  return date;
}

/** Last day a cancellation must arrive so the contract ends at `termEnd`. */
export function noticeDeadline(contract: Pick<Contract, "noticeAmount" | "noticeUnit">, termEnd: Ymd): Ymd {
  const n = contract.noticeAmount;
  if (contract.noticeUnit === "months") return addMonths(termEnd, -n);
  return addDays(termEnd, -(contract.noticeUnit === "weeks" ? 7 * n : n));
}

export type ContractStatus =
  /** Cancel by `date` to end the contract at `termEnd`. */
  | { kind: "deadline"; date: Ymd; termEnd: Ymd }
  /** Past the term (or its deadline): cancellable every month. */
  | { kind: "monthly" }
  /** Ends on its own at `termEnd`; nothing to cancel. */
  | { kind: "runs"; termEnd: Ymd }
  | { kind: "ended"; termEnd: Ymd };

export function contractStatus(contract: Contract, today: Ymd): ContractStatus {
  const { termEnd, after } = contract;
  if (after === "ends") return today <= termEnd ? { kind: "runs", termEnd } : { kind: "ended", termEnd };
  const first = noticeDeadline(contract, termEnd);
  if (first >= today) return { kind: "deadline", date: first, termEnd };
  if (after === "monthly") return { kind: "monthly" };
  // Renews for a year at a time: move on to the first term whose deadline is still ahead.
  let k = Math.max(1, parts(today).y - parts(termEnd).y - 1);
  for (;;) {
    const end = addMonths(termEnd, 12 * k);
    const date = noticeDeadline(contract, end);
    if (date >= today) return { kind: "deadline", date, termEnd: end };
    k++;
  }
}

export type ExpenseDates = { due: Ymd | null; contract: ContractStatus | null };

export function expenseDates(expense: Pick<Expense, "dueDate" | "interval" | "contract">, today: Ymd): ExpenseDates {
  return {
    due: nextDueDate(expense, today),
    contract: expense.contract ? contractStatus(expense.contract, today) : null,
  };
}

/** Date the contract asks for attention: the cancellation deadline, or the day it ends on its own. */
export function contractDate(status: ContractStatus | null): Ymd | null {
  if (status?.kind === "deadline") return status.date;
  if (status?.kind === "runs") return status.termEnd;
  return null;
}

/** Earliest upcoming date of an expense, for sorting by date (null = no dates). */
export function nextDate(dates: ExpenseDates): Ymd | null {
  const c = contractDate(dates.contract);
  if (!dates.due) return c;
  if (!c) return dates.due;
  return c < dates.due ? c : dates.due;
}

export type UpcomingKind = "deadline" | "ends" | "due";
export type Upcoming = { expenseId: string; kind: UpcomingKind; date: Ymd; days: number };

/**
 * What happens within the next `days`: cancellation deadlines, contracts
 * running out, and payments that aren't monthly (those would show up every month).
 */
export function upcoming(
  expenses: Pick<Expense, "id" | "dueDate" | "interval" | "contract">[],
  today: Ymd,
  days = UPCOMING_DAYS,
): Upcoming[] {
  const out: Upcoming[] = [];
  const add = (expenseId: string, kind: UpcomingKind, date: Ymd | null) => {
    if (!date) return;
    const d = daysBetween(today, date);
    if (d >= 0 && d <= days) out.push({ expenseId, kind, date, days: d });
  };
  for (const e of expenses) {
    const dates = expenseDates(e, today);
    if (dates.contract?.kind === "deadline") add(e.id, "deadline", dates.contract.date);
    if (dates.contract?.kind === "runs") add(e.id, "ends", dates.contract.termEnd);
    if (e.interval !== "monthly") add(e.id, "due", dates.due);
  }
  const order: Record<UpcomingKind, number> = { deadline: 0, ends: 1, due: 2 };
  return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind]);
}
