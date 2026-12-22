"use client";

import { dayTone, lowestDay, type CalendarDay } from "@sums/core/engine/calendar";
import { dayOf, wholeEur, wholeSigned } from "./labels";
import type { CalendarState } from "./use-calendar";

/** What the month adds up to; in the current month only what is still ahead. */
export function MonthSums({ cal, days }: { cal: CalendarState; days: CalendarDay[] }) {
  const ahead = days.filter((d) => d.date > cal.today).flatMap((d) => d.events);
  const incoming = ahead.reduce((sum, e) => sum + Math.max(0, e.amount), 0);
  const outgoing = ahead.reduce((sum, e) => sum + Math.min(0, e.amount), 0);
  const current = cal.month === cal.first;
  const low = lowestDay(days);
  const end = days.at(-1)?.balance ?? null;
  return (
    <div className="cal-foot">
      {low && (
        <span>
          Tiefster Stand <b className={`n ${dayTone(low)}`}>{wholeEur(low.balance)}</b> <small>am {dayOf(low.date)}.</small>
        </span>
      )}
      <span>
        {current ? "Kommt noch" : "Kommt"} <b className="n text-pos">{wholeSigned(incoming)} €</b>
      </span>
      <span>
        {current ? "Geht noch ab" : "Geht ab"} <b className="n">{wholeSigned(outgoing)} €</b>
      </span>
      {end !== null && (
        <span>
          Monatsende <b className="n">{wholeEur(end)}</b>
        </span>
      )}
    </div>
  );
}
