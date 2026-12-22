import { CATEGORY_COLORS, ACCOUNT_COLORS, PERSON_COLORS } from "../model/empty";
import { DEFAULT_WEEKS_PER_MONTH, SCHEMA_VERSION, type Expense, type Interval, type Plan } from "../model/schema";

/**
 * Example plan for first-time visitors: a fictional couple, Alex and Sam.
 * It shows every feature once: periodic payments, commute fuel, savings
 * accounts, an income-weighted split, payment dates (three still missing) and
 * three "what if" scenarios.
 */
export function demoPlan(): Plan {
  let n = 0;
  const exp = (name: string, provider: string, interval: Interval, amount: number, categoryId: string, extra: Partial<Expense> = {}): Expense => ({
    id: `demo-exp-${++n}`,
    name,
    provider,
    interval,
    amount,
    categoryId,
    active: true,
    condition: null,
    notes: "",
    dueDate: null,
    contract: null,
    ...extra,
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    persons: [
      { id: "demo-alex", name: "Alex", color: PERSON_COLORS[0], officeDaysPerWeek: 3, commuteKm: 24, carId: "demo-car" },
      { id: "demo-sam", name: "Sam", color: PERSON_COLORS[1], officeDaysPerWeek: 0, commuteKm: 0, carId: null },
    ],
    cars: [{ id: "demo-car", name: "Kombi", consumption: 6.4, fuelType: "e10" }],
    incomes: [
      { id: "demo-inc-alex", label: "Gehalt Alex", personId: "demo-alex", amount: 2900, active: true, condition: null, dueDate: "2026-01-27" },
      { id: "demo-inc-sam", label: "Gehalt Sam", personId: "demo-sam", amount: 2350, active: true, condition: null, dueDate: "2026-01-31" },
      { id: "demo-inc-parental", label: "Elterngeld Sam", personId: "demo-sam", amount: 1450, active: false, condition: null, dueDate: "2026-01-31" },
      { id: "demo-inc-child", label: "Kindergeld", personId: null, amount: 255, active: false, condition: null, dueDate: "2026-01-08" },
    ],
    categories: [
      { id: "demo-cat-home", name: "Wohnen", color: CATEGORY_COLORS[0] },
      { id: "demo-cat-ins", name: "Versicherungen", color: CATEGORY_COLORS[2] },
      { id: "demo-cat-mob", name: "Mobilität", color: CATEGORY_COLORS[1] },
      { id: "demo-cat-sub", name: "Abos & Verträge", color: CATEGORY_COLORS[4] },
    ],
    expenses: [
      exp("Miete (warm)", "Vermieter", "monthly", 1240, "demo-cat-home", { dueDate: "2026-01-01" }),
      exp("Strom", "Stadtwerke", "monthly", 78, "demo-cat-home", {
        dueDate: "2026-01-15",
        contract: { termEnd: "2026-12-31", noticeAmount: 6, noticeUnit: "weeks", after: "yearly" },
      }),
      exp("Internet", "Provider", "monthly", 40, "demo-cat-home", { dueDate: "2026-01-05" }),
      exp("Rundfunkbeitrag", "Beitragsservice", "quarterly", 55.08, "demo-cat-home", { dueDate: "2026-02-15" }),
      exp("Hausrat", "Versicherer", "yearly", 96, "demo-cat-ins", {
        dueDate: "2026-04-01",
        contract: { termEnd: "2026-03-31", noticeAmount: 3, noticeUnit: "months", after: "yearly" },
      }),
      exp("Haftpflicht", "Versicherer", "yearly", 68, "demo-cat-ins", { dueDate: "2026-07-01" }),
      exp("Berufsunfähigkeit Alex", "Versicherer", "monthly", 62, "demo-cat-ins", { dueDate: "2026-01-03" }),
      exp("Kfz-Versicherung", "Versicherer", "yearly", 540, "demo-cat-mob", {
        dueDate: "2026-01-01",
        contract: { termEnd: "2026-12-31", noticeAmount: 1, noticeUnit: "months", after: "yearly" },
      }),
      exp("Kfz-Steuer", "Zoll", "yearly", 118, "demo-cat-mob", { dueDate: "2026-05-10" }),
      exp("Deutschlandticket Sam", "Verkehrsverbund", "monthly", 63, "demo-cat-mob", { dueDate: "2026-01-10" }),
      exp("Handyvertrag Alex", "Mobilfunk", "monthly", 15, "demo-cat-sub", {
        dueDate: "2026-01-20",
        contract: { termEnd: "2027-06-30", noticeAmount: 1, noticeUnit: "months", after: "monthly" },
      }),
      exp("Handyvertrag Sam", "Mobilfunk", "monthly", 12, "demo-cat-sub"),
      exp("Streaming", "Videodienst", "monthly", 13.99, "demo-cat-sub", { dueDate: "2026-01-12" }),
      exp("Musik", "Musikdienst", "monthly", 10.99, "demo-cat-sub"),
      exp("Fitnessstudio", "Studio", "monthly", 35, "demo-cat-sub", {
        contract: { termEnd: "2027-01-31", noticeAmount: 3, noticeUnit: "months", after: "monthly" },
      }),
    ],
    variableCosts: [
      { id: "demo-var-food", label: "Lebensmittel", kind: "fixed", amount: 620, active: true, condition: null },
      { id: "demo-var-drug", label: "Drogerie & Haushalt", kind: "fixed", amount: 70, active: true, condition: null },
      { id: "demo-var-fuel", label: "Tanken Alex", kind: "commute-fuel", personId: "demo-alex", active: true, condition: null },
      { id: "demo-var-fun", label: "Ausgehen & Freizeit", kind: "fixed", amount: 160, active: true, condition: null },
    ],
    savings: [
      { id: "demo-sav-emergency", name: "Notgroschen", amount: 200, active: true, condition: null, accountId: "demo-acc-cash", dueDate: "2026-01-02" },
      { id: "demo-sav-holiday", name: "Urlaub", amount: 200, active: true, condition: null, accountId: "demo-acc-cash", dueDate: "2026-01-02" },
      { id: "demo-sav-car", name: "Nächstes Auto", amount: 150, active: true, condition: null, accountId: "demo-acc-cash", dueDate: "2026-01-02" },
      { id: "demo-sav-etf", name: "ETF-Sparplan", amount: 400, active: true, condition: null, accountId: "demo-acc-depot", dueDate: "2026-01-02" },
    ],
    accounts: [
      { id: "demo-acc-cash", name: "Tagesgeld", kind: "account", color: ACCOUNT_COLORS[0], balance: 6500, rate: 2.25 },
      { id: "demo-acc-depot", name: "ETF-Depot", kind: "depot", color: ACCOUNT_COLORS[1], balance: 14000, rate: 6 },
    ],
    switches: [
      {
        id: "demo-sw-parental",
        name: "Elternzeit Sam",
        on: false,
        effects: [
          { id: "demo-e1", type: "set", target: { entity: "income", id: "demo-inc-sam", field: "amount" }, value: 0 },
          { id: "demo-e2", type: "enable", entity: "income", targetId: "demo-inc-parental" },
          { id: "demo-e3", type: "enable", entity: "income", targetId: "demo-inc-child" },
          { id: "demo-e4", type: "disable", entity: "expense", targetId: "demo-exp-10" },
        ],
      },
      {
        id: "demo-sw-move",
        name: "Größere Wohnung",
        on: false,
        effects: [
          { id: "demo-e5", type: "set", target: { entity: "expense", id: "demo-exp-1", field: "amount" }, value: 1580 },
          { id: "demo-e6", type: "set", target: { entity: "person", id: "demo-alex", field: "commuteKm" }, value: 9 },
        ],
      },
      {
        id: "demo-sw-raise",
        name: "Gehaltserhöhung Alex",
        on: false,
        effects: [{ id: "demo-e7", type: "set", target: { entity: "income", id: "demo-inc-alex", field: "amount" }, value: 3150 }],
      },
    ],
    settings: {
      fuelPriceE10: 1.75,
      fuelPriceDiesel: 1.65,
      allowanceCap: 800,
      weeksPerMonth: DEFAULT_WEEKS_PER_MONTH,
      surplusAccountId: "demo-acc-cash",
      splitMode: "income",
      commute: true,
      // The plan closes every year where it started, so this stays plausible on any later date.
      balance: { amount: 1480, date: "2025-12-22" },
      allowanceDate: "2026-01-02",
      surplusDate: "2026-01-02",
    },
  };
}
