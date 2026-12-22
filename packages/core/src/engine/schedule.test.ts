import { describe, expect, it } from "vitest";
import type { Contract } from "../model/schema";
import { addDays, addMonths, contractStatus, daysBetween, nextDate, nextDueDate, noticeDeadline, todayYmd, upcoming } from "./schedule";

const contract = (termEnd: string, after: Contract["after"], noticeAmount = 1, noticeUnit: Contract["noticeUnit"] = "months"): Contract => ({
  termEnd,
  noticeAmount,
  noticeUnit,
  after,
});

describe("date arithmetic", () => {
  it("keeps the last day of shorter months", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2027-03-31", -1)).toBe("2027-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonths("2027-01-15", -13)).toBe("2025-12-15");
  });
  it("adds days across months and years", () => {
    expect(addDays("2027-01-31", -42)).toBe("2026-12-20");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-11-29", "2026-11-30")).toBe(1);
    expect(daysBetween("2026-03-01", "2026-02-27")).toBe(-2);
  });
  it("uses the local calendar day for today", () => {
    expect(todayYmd(new Date(2026, 10, 29, 23, 59))).toBe("2026-11-29");
  });
});

describe("nextDueDate", () => {
  it("repeats the due date with the interval", () => {
    expect(nextDueDate({ dueDate: "2026-01-01", interval: "yearly" }, "2026-11-29")).toBe("2027-01-01");
    expect(nextDueDate({ dueDate: "2026-02-15", interval: "quarterly" }, "2026-11-29")).toBe("2027-02-15");
    expect(nextDueDate({ dueDate: "2026-02-15", interval: "quarterly" }, "2026-11-15")).toBe("2026-11-15");
    expect(nextDueDate({ dueDate: "2024-07-01", interval: "half-yearly" }, "2026-11-29")).toBe("2027-01-01");
    expect(nextDueDate({ dueDate: "2026-01-15", interval: "monthly" }, "2026-11-29")).toBe("2026-12-15");
  });
  it("keeps the original day after a short month", () => {
    expect(nextDueDate({ dueDate: "2027-01-31", interval: "monthly" }, "2027-02-01")).toBe("2027-02-28");
    expect(nextDueDate({ dueDate: "2027-01-31", interval: "monthly" }, "2027-03-01")).toBe("2027-03-31");
  });
  it("repeats backwards from a date in the future, and is null without one", () => {
    expect(nextDueDate({ dueDate: "2027-05-01", interval: "monthly" }, "2026-11-29")).toBe("2026-12-01");
    expect(nextDueDate({ dueDate: "2027-08-15", interval: "quarterly" }, "2026-11-29")).toBe("2027-02-15");
    expect(nextDueDate({ dueDate: "2027-10-01", interval: "yearly" }, "2026-11-29")).toBe("2027-10-01");
    expect(nextDueDate({ dueDate: null, interval: "yearly" }, "2026-11-29")).toBeNull();
  });
});

describe("contractStatus", () => {
  it("subtracts the notice period from the term end", () => {
    expect(noticeDeadline(contract("2026-12-31", "yearly"), "2026-12-31")).toBe("2026-11-30");
    expect(noticeDeadline(contract("x", "yearly", 6, "weeks"), "2027-01-31")).toBe("2026-12-20");
    expect(noticeDeadline(contract("x", "yearly", 14, "days"), "2027-01-31")).toBe("2027-01-17");
    expect(noticeDeadline(contract("x", "yearly", 3, "months"), "2027-05-31")).toBe("2027-02-28");
  });
  it("shows the deadline while it is ahead, including today", () => {
    expect(contractStatus(contract("2026-12-31", "yearly"), "2026-11-29")).toEqual({ kind: "deadline", date: "2026-11-30", termEnd: "2026-12-31" });
    expect(contractStatus(contract("2026-12-31", "monthly"), "2026-11-30")).toEqual({ kind: "deadline", date: "2026-11-30", termEnd: "2026-12-31" });
  });
  it("moves a yearly renewal on to the next term", () => {
    expect(contractStatus(contract("2026-12-31", "yearly"), "2026-12-01")).toEqual({ kind: "deadline", date: "2027-11-30", termEnd: "2027-12-31" });
    expect(contractStatus(contract("2020-03-31", "yearly", 3), "2026-11-29")).toEqual({ kind: "deadline", date: "2026-12-31", termEnd: "2027-03-31" });
    expect(contractStatus(contract("2020-03-31", "yearly", 3), "2027-01-01")).toEqual({ kind: "deadline", date: "2027-12-31", termEnd: "2028-03-31" });
  });
  it("becomes cancellable monthly after the deadline", () => {
    expect(contractStatus(contract("2026-12-31", "monthly"), "2026-12-01")).toEqual({ kind: "monthly" });
  });
  it("runs out on its own without a deadline", () => {
    expect(contractStatus(contract("2026-12-31", "ends", 3), "2026-12-31")).toEqual({ kind: "runs", termEnd: "2026-12-31" });
    expect(contractStatus(contract("2026-12-31", "ends", 3), "2027-01-01")).toEqual({ kind: "ended", termEnd: "2026-12-31" });
  });
});

describe("upcoming", () => {
  const today = "2026-11-29";
  const base = { dueDate: null, contract: null } as const;
  const items = [
    { ...base, id: "car", interval: "yearly" as const, dueDate: "2026-01-01", contract: contract("2026-12-31", "yearly") },
    { ...base, id: "liability", interval: "yearly" as const, dueDate: "2025-12-15" },
    { ...base, id: "power", interval: "monthly" as const, dueDate: "2026-01-15", contract: contract("2027-01-31", "yearly", 6, "weeks") },
    { ...base, id: "gym", interval: "monthly" as const, contract: contract("2026-12-20", "ends") },
    { ...base, id: "later", interval: "yearly" as const, dueDate: "2026-03-01" },
  ];
  it("lists deadlines, contracts running out and non-monthly payments in the window, by date", () => {
    expect(upcoming(items, today)).toEqual([
      { expenseId: "car", kind: "deadline", date: "2026-11-30", days: 1 },
      { expenseId: "liability", kind: "due", date: "2026-12-15", days: 16 },
      { expenseId: "power", kind: "deadline", date: "2026-12-20", days: 21 },
      { expenseId: "gym", kind: "ends", date: "2026-12-20", days: 21 },
    ]);
  });
  it("sorts by the earliest date of an item", () => {
    expect(nextDate({ due: "2027-01-01", contract: { kind: "deadline", date: "2026-11-30", termEnd: "2026-12-31" } })).toBe("2026-11-30");
    expect(nextDate({ due: "2026-12-15", contract: { kind: "monthly" } })).toBe("2026-12-15");
    expect(nextDate({ due: null, contract: null })).toBeNull();
  });
});
