"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { ArrowRight, CalendarClock } from "lucide-react";
import { formatDate, formatDaysAhead, formatEur } from "@sums/core/format";
import { daysBetween, expenseDates, todayYmd, upcoming, URGENT_DAYS, UPCOMING_DAYS, type ContractStatus, type Ymd } from "@sums/core/engine/schedule";
import type { Expense } from "@sums/core/model/schema";
import { shortDate } from "./calendar/labels";
import { usePlan } from "./plan-provider";

/** Link target that opens the fixed costs sorted by date. */
export const BY_DATE_HREF = "/fixkosten?sortierung=termin";

function onVisible(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
}
const noSubscription = () => () => {};

/**
 * Today in the viewer's time zone, re-read when the tab comes back (e.g. after midnight).
 * Null while rendering on the server, so dates appear only after hydration.
 */
export function useToday(): Ymd | null {
  return useSyncExternalStore(onVisible, todayYmd, () => null);
}

/** The overview hint links to the fixed costs with ?sortierung=termin. */
export function useSortByDateParam(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => new URLSearchParams(window.location.search).get("sortierung") === "termin",
    () => false,
  );
}

export function hasDates(e: Pick<Expense, "dueDate" | "contract">): boolean {
  return e.dueDate != null || e.contract != null;
}

/** Text colour for a date that needs action: red up to two weeks ahead, yellow up to the hint window. */
function urgency(days: number): "neg" | "warn" | "" {
  if (days <= URGENT_DAYS) return "neg";
  if (days <= UPCOMING_DAYS) return "warn";
  return "";
}

function dayText(date: Ymd, today: Ymd): string {
  const days = daysBetween(today, date);
  return days <= 1 ? formatDaysAhead(days) : formatDate(date, today);
}

function contractText(status: ContractStatus, today: Ymd): { text: string; tone: string; title: string } {
  switch (status.kind) {
    case "deadline":
      return {
        text: `kündbar bis ${dayText(status.date, today)}`,
        tone: urgency(daysBetween(today, status.date)),
        title: `Kündigung muss bis ${formatDate(status.date)} ankommen, dann endet der Vertrag am ${formatDate(status.termEnd)}`,
      };
    case "monthly":
      return { text: "monatlich kündbar", tone: "", title: "Die Laufzeit ist vorbei, der Vertrag ist jeden Monat kündbar" };
    case "runs":
      return { text: `läuft bis ${dayText(status.termEnd, today)}`, tone: "", title: `Der Vertrag endet am ${formatDate(status.termEnd)} von selbst` };
    case "ended":
      return { text: "Vertrag beendet", tone: "", title: `Der Vertrag ist am ${formatDate(status.termEnd)} ausgelaufen` };
  }
}

/** Date column: the day of a monthly payment, or the next date of the others (always within a year, so without the year). */
export function DueCell({ expense, today }: { expense: Expense; today: Ymd | null }) {
  const due = today && expenseDates(expense, today).due;
  if (!due) return <span className="opacity-40">–</span>;
  const day = Number(expense.dueDate!.slice(8));
  return (
    <span title={`Nächste Abbuchung am ${formatDate(due)}`}>{expense.interval !== "monthly" ? shortDate(due) : day === 31 ? "Monatsende" : `jeden ${day}.`}</span>
  );
}

/** Next to the name: a contract date that needs attention soon, or every contract date with `always`. */
export function DeadlineTag({ expense, today, always }: { expense: Expense; today: Ymd | null; always?: boolean }) {
  const status = today ? expenseDates(expense, today).contract : null;
  if (!today || !status) return null;
  const c = contractText(status, today);
  if (!c.tone && !always) return null;
  return (
    <span className={`tag ${c.tone}`} title={c.title}>
      {c.text}
    </span>
  );
}

/** Overview hint: what is due or has to be cancelled within the next 30 days. Renders nothing otherwise. */
export function UpcomingHint() {
  const { plan, result } = usePlan();
  const today = useToday();
  const items = useMemo(
    () => (today ? upcoming(plan.expenses.filter((e) => hasDates(e) && result.expenses[e.id]?.status.active), today) : []),
    [plan.expenses, result.expenses, today],
  );
  if (!today || items.length === 0) return null;
  const byId = new Map(plan.expenses.map((e) => [e.id, e]));
  return (
    <section className="panel mb-4">
      <Link href={BY_DATE_HREF} className="ov-head group">
        <CalendarClock size={17} className="ov-icon" />
        <span className="ov-title">In den nächsten {UPCOMING_DAYS} Tagen</span>
        <span className="sp" />
        <ArrowRight size={16} className="text-fg-3 transition group-hover:translate-x-0.5 group-hover:text-brand" />
      </Link>
      <div className="ov-body">
        {items.map((u) => {
          const e = byId.get(u.expenseId)!;
          const what = u.kind === "deadline" ? "kündbar bis" : u.kind === "ends" ? "Vertrag endet" : `${formatEur(e.amount)} Abbuchung`;
          const tone = u.kind === "deadline" ? urgency(u.days) : "";
          return (
            <div key={`${u.expenseId}:${u.kind}`} className="li">
              <span className="k truncate">
                {e.name || "(ohne Namen)"} <span className="text-fg-3 text-[13px]">{what}</span>
              </span>
              <span className={`tag ${tone}`} title={formatDate(u.date)}>
                {u.days <= 1 ? formatDaysAhead(u.days) : formatDate(u.date, today)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
