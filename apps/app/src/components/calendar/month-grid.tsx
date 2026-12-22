"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { dayTone, lowestDay, type CalendarDay } from "@sums/core/engine/calendar";
import { addDays, daysInMonthOf, weekdayIndex, type Ymd } from "@sums/core/engine/schedule";
import { dayOf, longDate, whole, wholeEur, wholeSigned } from "./labels";
import { EventMark } from "./day-list";
import type { CalendarState } from "./use-calendar";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MAX_ROWS = 4;

/** One month with the balance at the end of each day. Payments can be dragged to another day. */
export function MonthGrid({ cal, days }: { cal: CalendarState; days: CalendarDay[] }) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<Ymd | null>(null);
  const { month } = cal;
  const byDate = new Map(days.map((d) => [d.date, d]));
  const low = lowestDay(days);
  const offset = weekdayIndex(month);
  const cells = Array.from({ length: Math.ceil((offset + daysInMonthOf(month)) / 7) * 7 }, (_, i) => addDays(month, i - offset));
  /** Arrow keys walk through the days, also into the next month. */
  const onKeyDown = (e: React.KeyboardEvent, date: Ymd) => {
    const offsetBy = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!offsetBy) return;
    const target = addDays(date, offsetBy);
    if (target < cal.first || target > cal.last) return;
    e.preventDefault();
    flushSync(() => cal.select(target));
    document.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
  };
  const endDrag = () => {
    setDrag(null);
    setOver(null);
  };

  return (
    <div className="cal-month">
      <div className="cal-weekdays" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="cal-cells">
        {cells.map((date) => {
          const d = byDate.get(date);
          if (!d) {
            return (
              <div className="cal-cell out" key={date}>
                <span className="cal-num">{dayOf(date)}</span>
              </div>
            );
          }
          const shown = d.events.length > MAX_ROWS ? MAX_ROWS - 1 : MAX_ROWS;
          const rest = d.events.slice(shown);
          const state = [dayTone(d), d.events.length === 0 && "still", date < cal.today && "past", date === cal.selected && "is-sel", date === cal.today && "is-today", over === date && "over"];
          return (
            <div
              key={date}
              className={`cal-cell ${state.filter(Boolean).join(" ")}`}
              onDragOver={(e) => {
                if (!drag) return;
                e.preventDefault();
                if (over !== date) setOver(date);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag) cal.moveTo(drag, date);
                endDrag();
              }}
            >
              <button
                className="cal-hit"
                data-day={date}
                aria-pressed={date === cal.selected}
                aria-label={`${longDate(date)}${d.balance === null ? "" : `, ${wholeEur(d.balance)}`}, ${d.events.length === 1 ? "1 Zahlung" : `${d.events.length} Zahlungen`}`}
                onClick={() => cal.select(date)}
                onKeyDown={(e) => onKeyDown(e, date)}
              />
              <span className="cal-num">{dayOf(date)}</span>
              {d.balance !== null && (
                <span className="cal-bal n">
                  {whole(d.balance)}
                  <span className="cal-unit"> €</span>
                </span>
              )}
              <div className="cal-rows">
                {d.events.slice(0, shown).map((e) => (
                  <button
                    key={e.key}
                    draggable={e.kind !== "everyday"}
                    className={`cal-row k-${e.kind}`}
                    title={`${e.name} ${wholeSigned(e.amount)} €${e.kind === "everyday" ? "" : " · Ziehen ändert den Tag"}`}
                    onClick={() => {
                      cal.select(date);
                      cal.openEvent(e.key, date);
                    }}
                    onDragStart={(ev) => {
                      ev.dataTransfer.setData("text/plain", e.name);
                      ev.dataTransfer.effectAllowed = "move";
                      setDrag(e.key);
                    }}
                    onDragEnd={endDrag}
                  >
                    <EventMark cal={cal} event={e} />
                    <span>{e.name || "(ohne Namen)"}</span>
                    <b className={`n ${e.amount > 0 ? "text-pos" : ""}`}>{wholeSigned(e.amount)}</b>
                  </button>
                ))}
                {rest.length > 0 && (
                  <span className="cal-more">
                    {rest.length} weitere <b className="n">{wholeSigned(rest.reduce((sum, e) => sum + e.amount, 0))}</b>
                  </span>
                )}
              </div>
              <div className="cal-dots" aria-hidden>
                {d.events.slice(0, 4).map((e) => (
                  <EventMark key={e.key} cal={cal} event={e} />
                ))}
              </div>
              {low?.date === date && <span className="cal-low tag">Tiefster Stand</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
