import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@sums/core/engine/calendar";
import { dayLines, REST, visibleWeeks, weeksOf } from "./day-lines";

const event = (key: string, amount: number): CalendarEvent => ({ key, name: key, kind: "fixed", amount, interval: "monthly" });
/** Groups by the part before the dash. */
const groupOf = (e: CalendarEvent) => ({ key: e.key.split("-")[0], name: e.key.split("-")[0].toUpperCase(), color: "red" });
const lines = (events: CalendarEvent[], room: number) => dayLines(events, room, groupOf).map((l) => [l.name, l.amount, l.events.length]);

describe("dayLines", () => {
  const events = [event("loan-car", -119), event("home-power", -78), event("loan-sofa", -48), event("fun-news", -10), event("fun-cloud", -3), event("pay", 50)];

  it("lists every payment while there is room", () => {
    expect(lines(events, 6)).toHaveLength(6);
    expect(lines(events, 6)[0]).toEqual(["loan-car", -119, 1]);
  });

  it("groups by category when there is not, and keeps the name of a lone payment", () => {
    expect(lines(events, 4)).toEqual([
      ["LOAN", -167, 2],
      ["home-power", -78, 1],
      ["pay", 50, 1],
      ["FUN", -13, 2],
    ]);
  });

  it("sums up the rest when not even the groups fit", () => {
    expect(lines(events, 2)).toEqual([
      ["LOAN", -167, 2],
      ["Weitere", -41, 4],
    ]);
    expect(dayLines(events, 1, groupOf)).toMatchObject([{ key: REST, amount: -208 }]);
  });

  it("never loses money", () => {
    for (const room of [1, 2, 3, 4, 5, 6]) {
      const sum = dayLines(events, room, groupOf).reduce((a, l) => a + l.amount, 0);
      expect(sum).toBeCloseTo(-208, 8);
      expect(dayLines(events, room, groupOf).length).toBeLessThanOrEqual(room);
    }
  });
});

describe("weeks", () => {
  it("covers a month from Monday to Sunday", () => {
    // December 2026 starts on a Tuesday, February 2027 on a Monday with exactly four weeks.
    expect(weeksOf("2026-12-01")).toHaveLength(5);
    expect(weeksOf("2026-12-01")[0][0]).toBe("2026-11-30");
    expect(weeksOf("2026-12-01")[4][6]).toBe("2027-01-03");
    expect(weeksOf("2027-02-01")).toHaveLength(4);
  });

  it("shows the whole month, whatever is over already", () => {
    expect(visibleWeeks("2026-12-01", "2026-12-27")).toEqual(weeksOf("2026-12-01"));
    expect(visibleWeeks("2027-01-01", "2026-12-28")).toEqual(weeksOf("2027-01-01"));
  });

  it("adds a week once today is in the last one", () => {
    const weeks = visibleWeeks("2026-12-01", "2026-12-28");
    expect(weeks).toHaveLength(6);
    expect(weeks[0][0]).toBe("2026-11-30");
    expect(weeks[5]).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"]);
    // February 2027 ends on a Sunday, so nothing of March would be visible otherwise.
    expect(visibleWeeks("2027-02-01", "2027-02-28").at(-1)![0]).toBe("2027-03-01");
  });
});
