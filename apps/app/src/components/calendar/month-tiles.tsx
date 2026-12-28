"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDown } from "lucide-react";
import { Popover } from "radix-ui";
import { formatDelta, formatEur } from "@sums/core/format";
import { dayTone, lowestDay, type CalendarDay, type CalendarEvent } from "@sums/core/engine/calendar";
import { addDays, type Ymd } from "@sums/core/engine/schedule";
import { dayLines, REST } from "./day-lines";
import { EventMark, PaymentRow } from "./day-list";
import { amountTone, compact, dayOf, longDate, monthName, monthOf, monthShort, whole, wholeEur, wholeSigned, wholeSignedEur } from "./labels";
import type { CalendarState } from "./use-calendar";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const dayTotal = (d: CalendarDay) => d.events.reduce((sum, e) => sum + e.amount, 0);
const dayVolume = (d: CalendarDay) => d.events.reduce((sum, e) => sum + Math.abs(e.amount), 0);

type Drag = { key: string | null; start: (key: string) => void; end: () => void };

/** The whole month. Days with a payment are tiles, the others recede; the edges show the neighbouring months. */
export function MonthTiles({ cal }: { cal: CalendarState }) {
  const [dragged, setDragged] = useState<string | null>(null);
  const byDate = new Map(cal.days.map((d) => [d.date, d]));
  const ofMonth = cal.days.filter((d) => monthOf(d.date) === monthOf(cal.month));
  const busiest = Math.max(1, ...ofMonth.map(dayVolume));
  const low = lowestDay(ofMonth)?.date;

  /** Arrow keys walk through the days, also into the next month. */
  const onKeyDown = (e: React.KeyboardEvent, date: Ymd) => {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!offset) return;
    const target = addDays(date, offset);
    if (target < cal.first || target > cal.last) return;
    e.preventDefault();
    flushSync(() => cal.select(target));
    document.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
  };

  return (
    <section className="cal-tiles" aria-label="Monat">
      <div className="cal-weekdays" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      {cal.weeks.map((week) => (
        <Week
          key={week[0]}
          cal={cal}
          week={week}
          byDate={byDate}
          low={low}
          busiest={busiest}
          drag={{ key: dragged, start: setDragged, end: () => setDragged(null) }}
          onKeyDown={onKeyDown}
        />
      ))}
    </section>
  );
}

type WeekProps = {
  cal: CalendarState;
  week: Ymd[];
  byDate: Map<Ymd, CalendarDay>;
  low: Ymd | undefined;
  busiest: number;
  drag: Drag;
  onKeyDown: (e: React.KeyboardEvent, date: Ymd) => void;
};

/** One row of tiles, as tall as every other. How many lines fit is measured; a day with more can be expanded. */
function Week({ cal, week, byDate, low, busiest, drag, onKeyDown }: WeekProps) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(3);
  const [over, setOver] = useState<Ymd | null>(null);
  /** The day shown in full, and the height of its tile. */
  const [expanded, setExpanded] = useState<{ date: Ymd; height: number } | null>(null);
  useEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => setRoom(roomIn(el.clientHeight)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  /** Only single payments with a date of their own can be moved. */
  const dragProps = (event: CalendarEvent | null) => ({
    draggable: event !== null && event.kind !== "everyday",
    onDragStart: (ev: React.DragEvent) => {
      if (!event) return;
      ev.dataTransfer.setData("text/plain", event.name);
      ev.dataTransfer.effectAllowed = "move";
      // Hiding the expanded day right away would cancel the drag that starts in it.
      setTimeout(() => drag.start(event.key));
    },
    onDragEnd: () => {
      drag.end();
      setOver(null);
      setExpanded(null);
    },
  });

  return (
    <div className="cal-week" ref={box}>
      {week.map((date) => {
        const d = byDate.get(date);
        if (!d) return <span key={date} />;
        const sum = dayTotal(d);
        const isToday = date === cal.today;
        const state = [
          dayTone(d),
          d.events.length === 0 && "still",
          date < cal.today && "past",
          monthOf(date) !== monthOf(cal.month) && "out",
          date === cal.selected && "is-sel",
          isToday && "is-today",
          drag.key && over === date && "over",
        ];
        const day = dayOf(date);
        const label = day === 1 && monthOf(date) !== monthOf(cal.month);
        return (
          <div className="cal-cell" key={date}>
            <Popover.Root open={expanded?.date === date} onOpenChange={(open) => !open && setExpanded(null)}>
              <Popover.Anchor asChild>
                <div
                  className={`cal-tile ${state.filter(Boolean).join(" ")}`}
                  onDragOver={(e) => {
                    if (!drag.key) return;
                    e.preventDefault();
                    if (over !== date) setOver(date);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (drag.key) cal.moveTo(drag.key, date);
                    drag.end();
                    setOver(null);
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
                  <div className="cal-tile-head">
                    {label ? (
                      <span className="cal-num cal-new-month">
                        1. <span className="cal-long">{monthName(date)}</span>
                        <span className="cal-short">{monthShort(date)}</span>
                      </span>
                    ) : (
                      <span className="cal-num">{day}</span>
                    )}
                    <span className="cal-bal n" title={low === date ? "Tiefster Stand" : undefined}>
                      {d.balance !== null && <span className={`cal-wide ${Math.abs(d.balance) >= 9999.5 ? "long" : ""}`}>{wholeEur(d.balance)}</span>}
                      {/* Phones have no room for names: without a balance they show what the day adds up to. */}
                      {(d.balance !== null || !cal.balance) && <PhoneAmount value={d.balance ?? sum} signed={d.balance === null} />}
                    </span>
                  </div>
                  <div className="cal-lines">
                    {dayLines(d.events, room, cal.groupOf).map((line) => {
                      const single = line.events.length === 1 ? line.events[0] : null;
                      return (
                        <button
                          key={line.key}
                          className="cal-line"
                          aria-expanded={single ? undefined : expanded?.date === date}
                          title={line.events.map((e) => `${e.name || "(ohne Namen)"} ${formatDelta(e.amount)}`).join("\n")}
                          onClick={(e) => {
                            if (!single) return setExpanded({ date, height: e.currentTarget.closest<HTMLElement>(".cal-tile")!.offsetHeight });
                            cal.select(date);
                            cal.openEvent(single.key, date);
                          }}
                          {...dragProps(single)}
                        >
                          {line.key === REST ? <i className="cal-dot k-everyday" /> : <EventMark cal={cal} event={line.events[0]} />}
                          <span>{line.name || "(ohne Namen)"}</span>
                          {!single && (
                            <em>
                              {line.events.length}
                              <ChevronDown size={12} aria-hidden />
                            </em>
                          )}
                          <b className={`n ${amountTone(line.amount)}`}>{wholeSignedEur(line.amount)}</b>
                        </button>
                      );
                    })}
                  </div>
                  <DayBar cal={cal} day={d} busiest={busiest} />
                </div>
              </Popover.Anchor>
              <Popover.Portal>
                {/* Lies on top of its tile and grows from there, down or up, whichever has room. */}
                <Popover.Content
                  className={`cal-expanded ${drag.key ? "dragging" : ""}`}
                  aria-label={longDate(date)}
                  side="bottom"
                  align="start"
                  sideOffset={-(expanded?.height ?? 0)}
                  collisionPadding={12}
                >
                  <div className="cal-expanded-head">
                    <b>{longDate(date)}</b>
                    {d.balance !== null && <b className={`cal-stand n ${dayTone(d)}`}>{formatEur(d.balance)}</b>}
                  </div>
                  {d.events.map((e) => (
                    <PaymentRow
                      key={e.key}
                      cal={cal}
                      event={e}
                      date={date}
                      onClick={() => {
                        setExpanded(null);
                        cal.openEvent(e.key, date);
                      }}
                      {...dragProps(e)}
                    />
                  ))}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        );
      })}
    </div>
  );
}

/** An amount for a tile on a phone, about 40 px wide: `4.213`, `+2.880` in smaller type, `12,3k`. */
function PhoneAmount({ value, signed }: { value: number; signed: boolean }) {
  if (signed && value === 0) return null;
  const text = Math.abs(value) >= 9999.5 ? `${signed && value > 0 ? "+" : ""}${compact(value)}` : signed ? wholeSigned(value) : whole(value);
  return <span className={`cal-phone ${text.length > 5 ? "long" : ""}`}>{text}</span>;
}

/** How many lines fit into a week of this height. The numbers match the tile styles in globals.css. */
function roomIn(height: number): number {
  const low = window.matchMedia("(max-height: 820px)").matches;
  // Narrow tiles have the balance below the day instead of next to it.
  const stacked = window.matchMedia("(max-width: 1199px)").matches ? 24 : 0;
  return Math.max(1, Math.floor((height - (low ? 38 : 48) - stacked) / (low ? 25 : 28)));
}

/** On phones: one segment per category, longer on expensive days. */
function DayBar({ cal, day, busiest }: { cal: CalendarState; day: CalendarDay; busiest: number }) {
  const volume = dayVolume(day);
  if (volume === 0) return null;
  const parts = new Map<string, { color: string; value: number }>();
  for (const e of day.events) {
    const { key, color } = cal.groupOf(e);
    parts.set(key, { color, value: (parts.get(key)?.value ?? 0) + Math.abs(e.amount) });
  }
  return (
    <span className="cal-daybar" aria-hidden style={{ width: `${18 + 82 * Math.sqrt(Math.min(1, volume / busiest))}%` }}>
      {[...parts].map(([key, p]) => (
        <i key={key} style={{ flex: Math.max(p.value / volume, 0.12), background: p.color }} />
      ))}
    </span>
  );
}
