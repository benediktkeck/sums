"use client";

import { FlaskConical } from "lucide-react";
import { formatDelta, formatEur } from "@sums/core/format";
import { dayTone, type CalendarDay } from "@sums/core/engine/calendar";
import { INTERVAL_LABEL } from "@sums/core/model/ops";
import { amountTone, dayMonth, monthOf, monthYear, weekdayShort } from "./labels";
import type { CalendarState } from "./use-calendar";

type Event = CalendarDay["events"][number];

/** Colour square in front of a booking; trial bookings get their icon instead. */
export function EventMark({ cal, event }: { cal: CalendarState; event: Event }) {
  if (event.kind === "trial") return <FlaskConical className="cal-flask k-trial" aria-hidden />;
  return <i className="cal-dot" style={{ background: cal.groupOf(event).color }} />;
}

/** A payment as a row; opens its date (or the trial booking, or what the everyday costs are). */
export function PaymentRow({ cal, event, date, ...props }: { cal: CalendarState; event: Event; date: string } & React.ComponentProps<"button">) {
  const hint =
    event.kind === "trial" ? "Test" : event.kind === "everyday" ? "bis Sonntag" : event.interval && event.interval !== "monthly" ? INTERVAL_LABEL[event.interval].toLowerCase() : null;
  return (
    <button className={`cal-pay k-${event.kind}`} onClick={() => cal.openEvent(event.key, date)} {...props}>
      <EventMark cal={cal} event={event} />
      <span>
        {event.name || "(ohne Namen)"}
        {hint && <small>{hint}</small>}
      </span>
      <b className={`n ${amountTone(event.amount)}`}>{formatDelta(event.amount)}</b>
    </button>
  );
}

/** Starts a new month within the list. */
const startsMonth = (day: CalendarDay, before: CalendarDay | undefined) => before !== undefined && monthOf(before.date) !== monthOf(day.date);

/** One block per day with a booking: date and evening balance on top, below what changed it. */
export function DayList({ cal, days }: { cal: CalendarState; days: CalendarDay[] }) {
  const blocks = days.filter((d) => d.events.length > 0 || d.date === cal.today);

  return (
    <div className="cal-list">
      {blocks.map((d, i) => (
        <div key={d.date} className={`cal-block ${d.date === cal.selected ? "is-sel" : ""}`}>
          {startsMonth(d, blocks[i - 1]) && <h2 className="cal-list-month">{monthYear(d.date)}</h2>}
          <button className="cal-block-head" aria-pressed={d.date === cal.selected} onClick={() => cal.select(d.date)}>
            <b>
              {d.date === cal.today ? "Heute" : weekdayShort(d.date)}, {dayMonth(d.date)}
            </b>
            {d.balance !== null && (
              <b className={`cal-stand n ${dayTone(d)}`}>{formatEur(d.balance)}</b>
            )}
          </button>
          {d.events.map((e) => (
            <PaymentRow key={e.key} cal={cal} event={e} date={d.date} />
          ))}
          {d.events.length === 0 && (
            <div className="cal-pay plain">
              <span>Keine Zahlung</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
