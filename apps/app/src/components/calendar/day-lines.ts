import type { CalendarEvent } from "@sums/core/engine/calendar";
import { addDays, daysInMonthOf, weekdayIndex, type Ymd } from "@sums/core/engine/schedule";

/** Layout logic of the month tiles, free of React. */

/** What a booking is grouped by when a day is full: the category of a fixed cost, or its kind. */
export type Group = { key: string; name: string; color: string };

/** One line in a tile: a single booking, or several under the name of their group. */
export type DayLine = { key: string; name: string; amount: number; events: CalendarEvent[] };

/** Key of the last line when not even the groups fit. */
export const REST = "rest";

const total = (events: CalendarEvent[]) => events.reduce((sum, e) => sum + e.amount, 0);

/** Single bookings while there is room for them, otherwise one line per group; `room` is at least 1. */
export function dayLines(events: CalendarEvent[], room: number, groupOf: (event: CalendarEvent) => Group): DayLine[] {
  const single = (e: CalendarEvent): DayLine => ({ key: e.key, name: e.name, amount: e.amount, events: [e] });
  if (events.length <= room) return events.map(single);
  const groups = new Map<string, DayLine>();
  for (const e of events) {
    const { key, name } = groupOf(e);
    const line = groups.get(key);
    if (line) line.events.push(e);
    else groups.set(key, { key: `group:${key}`, name, amount: 0, events: [e] });
  }
  const lines = [...groups.values()]
    .map((l) => (l.events.length === 1 ? single(l.events[0]) : { ...l, amount: total(l.events) }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  if (lines.length <= room) return lines;
  const rest = lines.slice(room - 1).flatMap((l) => l.events);
  return [...lines.slice(0, room - 1), { key: REST, name: "Weitere", amount: total(rest), events: rest }];
}

/** The weeks that touch a month, as rows of seven dates from Monday to Sunday. */
export function weeksOf(month: Ymd): Ymd[][] {
  const offset = weekdayIndex(month);
  const count = Math.ceil((offset + daysInMonthOf(month)) / 7);
  return Array.from({ length: count }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(month, w * 7 + i - offset)));
}

/**
 * Weeks to show for a month: all that touch it, so its first and last row reach
 * into the neighbouring months. In the last week of the current month the
 * following one is added, or there would be hardly anything ahead to look at.
 */
export function visibleWeeks(month: Ymd, today: Ymd): Ymd[][] {
  const weeks = weeksOf(month);
  const last = weeks.at(-1)!;
  const ending = today.slice(0, 7) === month.slice(0, 7) && today >= last[0];
  return ending ? [...weeks, last.map((d) => addDays(d, 7))] : weeks;
}
