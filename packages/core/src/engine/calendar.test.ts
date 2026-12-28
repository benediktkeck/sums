import { describe, expect, it } from "vitest";
import { demoPlan } from "../fixtures/demo-plan";
import { emptyPlan } from "../model/empty";
import type { Balance, Plan } from "../model/schema";
import { calculate } from "./calculate";
import { buildCalendar, dayTone, EVERYDAY, lowestDay, nextDates, payments, setPaymentDate, type Payment, type Trial } from "./calendar";

const pay = (key: string, amount: number, dueDate: string | null, interval: Payment["interval"] = "monthly"): Payment => ({
  key,
  ref: { entity: amount > 0 ? "income" : "expense", id: key },
  name: key,
  kind: amount > 0 ? "income" : "fixed",
  amount,
  interval,
  dueDate,
});

const run = (list: Payment[], opts: { variable?: number; trials?: Trial[]; balance?: Balance | null; today?: string; from?: string; to?: string } = {}) => {
  const today = opts.today ?? "2027-01-10";
  const cal = buildCalendar({
    payments: list,
    variable: opts.variable ?? 0,
    trials: opts.trials ?? [],
    balance: opts.balance === undefined ? { amount: 1000, date: today } : opts.balance,
    today,
    from: opts.from ?? "2027-01-01",
    to: opts.to ?? "2027-03-31",
  });
  return { ...cal, on: (date: string) => cal.days.find((d) => d.date === date)! };
};

const planCalendar = (plan: Plan, balance: Balance, to: string) => {
  const result = calculate(plan);
  return buildCalendar({ payments: payments(plan, result), variable: result.variable.total, trials: [], balance, today: balance.date, from: balance.date, to });
};

describe("buildCalendar", () => {
  it("counts payments on their day, starting the day after the known balance", () => {
    const c = run([pay("salary", 2000, "2026-01-27"), pay("rent", -900, "2026-01-10")]);
    expect(c.on("2027-01-09").balance).toBeNull();
    // Today's rent is already part of the balance that was entered today.
    expect(c.on("2027-01-10").balance).toBe(1000);
    expect(c.on("2027-01-26").balance).toBe(1000);
    expect(c.on("2027-01-27").balance).toBe(3000);
    expect(c.on("2027-02-10").balance).toBe(2100);
  });

  it("books variable costs and undated costs every Monday for the whole week", () => {
    // 300 variable + 120 / 12 undated yearly bill = 310 a month: 10 a day in January.
    const c = run([pay("bill", -120, null, "yearly")], { variable: 300 });
    // 11 January 2027 is a Monday.
    expect(c.on("2027-01-11").events).toMatchObject([{ key: EVERYDAY, kind: "everyday" }]);
    expect(c.on("2027-01-11").balance).toBeCloseTo(930, 8);
    expect(c.on("2027-01-17").balance).toBeCloseTo(930, 8);
    expect(c.on("2027-01-31").balance).toBeCloseTo(1000 - 21 * 10, 8);
    // The same 310 are gone after February, which has only 28 days (and ends on a Sunday).
    expect(c.on("2027-02-28").balance).toBeCloseTo(1000 - 210 - 310, 8);
  });

  it("leaves income without a date out until it gets one", () => {
    const undated = run([pay("salary", 3000, null)], { variable: 310 });
    // Only the 310 variable costs, 10 a day in January.
    expect(undated.on("2027-01-11").events).toMatchObject([{ key: EVERYDAY, amount: expect.closeTo(-70, 8) }]);
    expect(undated.on("2027-01-31").balance).toBeCloseTo(1000 - 210, 8);
    const dated = run([pay("salary", 3000, "2026-01-27")], { variable: 310 });
    expect(dated.on("2027-01-31").balance).toBeCloseTo(1000 - 210 + 3000, 8);
    // Carried forward from an older balance, it is missing as well.
    const carried = run([pay("salary", 3000, null)], { balance: { amount: 1000, date: "2026-12-20" } });
    expect(carried.todayBalance).toBe(1000);
  });

  it("books the rest of the current week tomorrow", () => {
    // 12 January is a Tuesday: Wednesday to Sunday are left.
    const c = run([], { variable: 310, today: "2027-01-12" });
    expect(c.on("2027-01-12")).toMatchObject({ events: [], balance: 1000 });
    expect(c.on("2027-01-13").events[0].amount).toBeCloseTo(-50, 8);
    expect(c.on("2027-01-14").events).toEqual([]);
    expect(c.on("2027-01-18").balance).toBeCloseTo(1000 - 50 - 70, 8);
  });

  it("never changes the balance on a day without a booking", () => {
    const { days } = planCalendar(demoPlan(), { amount: 1480, date: "2026-12-22" }, "2027-12-22");
    days.slice(1).forEach((d, i) => {
      const booked = d.events.reduce((sum, e) => sum + e.amount, 0);
      expect(d.balance! - days[i].balance!).toBeCloseTo(booked, 8);
    });
  });

  it("counts everyday costs of past days one by one when it carries a balance forward", () => {
    const c = run([], { variable: 310, today: "2027-01-12", balance: { amount: 1000, date: "2027-01-10" } });
    expect(c.todayBalance).toBeCloseTo(980, 8);
    // Entering that balance today must not change what is ahead.
    const pinned = run([], { variable: 310, today: "2027-01-12", balance: { amount: c.todayBalance!, date: "2027-01-12" } });
    expect(pinned.on("2027-03-31").balance).toBeCloseTo(c.on("2027-03-31").balance!, 8);
  });

  it("falls back to the last day of short months", () => {
    const c = run([pay("salary", 100, "2026-01-31")]);
    expect(c.days.filter((d) => d.events.length).map((d) => d.date)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });

  it("carries an older balance forward to today", () => {
    const c = run([pay("rent", -900, "2026-01-01"), pay("salary", 1500, "2026-01-28")], { balance: { amount: 1000, date: "2026-12-20" } });
    // +1500 on 28 December, -900 on 1 January
    expect(c.todayBalance).toBe(1600);
    expect(c.on("2027-01-10").balance).toBe(1600);
    expect(c.on("2027-01-05").balance).toBeNull();
  });

  it("shows payments without a balance", () => {
    const c = run([pay("rent", -900, "2026-01-01")], { balance: null });
    expect(c.todayBalance).toBeNull();
    expect(c.on("2027-02-01").events).toHaveLength(1);
    expect(c.on("2027-02-01").balance).toBeNull();
    expect(lowestDay(c.days)).toBeNull();
  });

  it("adds trial bookings from today on, but not to today's planned balance", () => {
    const c = run([], {
      trials: [
        { id: "t1", name: "Washing machine", amount: -300, date: "2027-01-10" },
        { id: "t2", name: "Refund", amount: 50, date: "2027-01-20" },
        { id: "t3", name: "Past", amount: -999, date: "2027-01-02" },
      ],
    });
    expect(c.todayBalance).toBe(1000);
    expect(c.on("2027-01-10").balance).toBe(700);
    expect(c.on("2027-01-20").balance).toBe(750);
  });

  it("builds up the reserve for a bill between two payments", () => {
    // 365 a year, due on 1 July: one more every day since 1 July 2026.
    const c = run([pay("insurance", -365, "2020-07-01", "yearly")], { to: "2027-07-02" });
    expect(c.on("2027-01-01").reserved).toBeCloseTo(184, 8);
    expect(c.on("2027-06-30").reserved).toBeCloseTo(364, 8);
    expect(c.on("2027-07-01").reserved).toBe(0);
    // The next stretch has 366 days (29 February 2028).
    expect(c.on("2027-07-02").reserved).toBeCloseTo(365 / 366, 8);
  });

  it("builds up the reserve from the last payment when the due date lies ahead", () => {
    const c = run([pay("fee", -90, "2027-02-28", "quarterly")], { today: "2027-01-01" });
    // 28 November to 28 February are 92 days; 34 have passed on 1 January.
    expect(c.on("2027-01-01").reserved).toBeCloseTo((90 * 34) / 92, 8);
  });

  it("tells spending reserved money from being overdrawn, and finds the lowest day", () => {
    expect(dayTone({ balance: 100, reserved: 50 })).toBe("");
    expect(dayTone({ balance: 40, reserved: 50 })).toBe("warn");
    expect(dayTone({ balance: -1, reserved: 0 })).toBe("bad");
    expect(dayTone({ balance: null, reserved: 50 })).toBe("");
    const c = run([pay("salary", 500, "2026-01-20"), pay("rent", -700, "2026-01-15")]);
    expect(lowestDay(c.days)).toMatchObject({ date: "2027-03-15", balance: 1000 - 3 * 700 + 2 * 500 });
  });
});

describe("payments", () => {
  it("lists what counts, with pocket money and surplus", () => {
    const plan = demoPlan();
    const list = payments(plan, calculate(plan));
    expect(list.filter((p) => p.kind === "income").map((p) => p.name)).toEqual(["Gehalt Alex", "Gehalt Sam"]);
    expect(list.find((p) => p.key === "allowance")?.amount).toBeLessThan(0);
    // One month of everything (yearly bills by their monthly share) uses up exactly the variable costs' worth.
    const result = calculate(plan);
    const monthly = list.reduce((sum, p) => sum + p.amount / { monthly: 1, quarterly: 3, "half-yearly": 6, yearly: 12 }[p.interval], 0);
    expect(monthly - result.variable.total).toBeCloseTo(0, 8);
  });

  /** A year later, counted day by day. */
  const afterOneYear = (plan: Plan, amount: number) => {
    const result = calculate(plan);
    return buildCalendar({
      payments: payments(plan, result),
      variable: result.variable.total,
      trials: [],
      balance: { amount, date: "2026-12-22" },
      today: "2027-12-22",
      from: "2027-12-01",
      to: "2027-12-31",
    }).todayBalance!;
  };

  it("closes a full year where it started", () => {
    expect(afterOneYear(demoPlan(), 1480)).toBeCloseTo(1480, 6);
  });

  it("loses the shortfall when the plan does not add up", () => {
    const plan = demoPlan();
    plan.incomes = plan.incomes.map((i) => (i.id === "demo-inc-sam" ? { ...i, active: false } : i));
    const { shortfall } = calculate(plan);
    expect(shortfall).toBeGreaterThan(0);
    expect(afterOneYear(plan, 0)).toBeCloseTo(-12 * shortfall, 6);
  });

  it("follows scenarios", () => {
    const plan = demoPlan();
    plan.switches = plan.switches.map((s) => ({ ...s, on: s.id === "demo-sw-parental" }));
    const names = payments(plan, calculate(plan)).map((p) => p.name);
    expect(names).toContain("Elterngeld Sam");
    expect(names).not.toContain("Gehalt Sam");
    expect(names).not.toContain("Deutschlandticket Sam");
  });

  it("is empty for a blank plan", () => {
    const plan = emptyPlan();
    expect(payments(plan, calculate(plan))).toEqual([]);
  });
});

describe("payment dates", () => {
  it("moves every occurrence when one is moved", () => {
    const plan = demoPlan();
    const rent = payments(plan, calculate(plan)).find((p) => p.name === "Miete (warm)")!;
    // Dragging February's rent must not drop January's.
    setPaymentDate(plan, rent.ref, "2027-02-15");
    const moved = payments(plan, calculate(plan)).find((p) => p.key === rent.key)!;
    expect(nextDates(moved, "2026-12-22", 3)).toEqual(["2027-01-15", "2027-02-15", "2027-03-15"]);
  });

  it("sets pocket money and surplus in the settings, and clears dates", () => {
    const plan = demoPlan();
    setPaymentDate(plan, { entity: "allowance" }, "2027-01-04");
    setPaymentDate(plan, { entity: "surplus" }, null);
    setPaymentDate(plan, { entity: "income", id: "demo-inc-alex" }, null);
    setPaymentDate(plan, { entity: "savings", id: "demo-sav-etf" }, "2027-01-05");
    expect(plan.settings).toMatchObject({ allowanceDate: "2027-01-04", surplusDate: null });
    expect(plan.incomes[0].dueDate).toBeNull();
    expect(plan.savings.find((s) => s.id === "demo-sav-etf")?.dueDate).toBe("2027-01-05");
    expect(nextDates({ dueDate: null, interval: "monthly" }, "2027-01-01", 3)).toEqual([]);
  });
});
