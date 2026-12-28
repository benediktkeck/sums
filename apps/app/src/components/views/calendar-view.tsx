"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, List } from "lucide-react";
import type { CalendarDay } from "@sums/core/engine/calendar";
import { addMonths, type Ymd } from "@sums/core/engine/schedule";
import { BalanceChart } from "../calendar/balance-chart";
import { CalendarDialogs } from "../calendar/calendar-dialogs";
import { DayList } from "../calendar/day-list";
import { monthYear } from "../calendar/labels";
import { MonthTiles } from "../calendar/month-tiles";
import { AccountCard, AssumptionsCard, DayCard, TrialButton } from "../calendar/side-cards";
import { useCalendar, type CalendarState, type Range } from "../calendar/use-calendar";
import { useToday } from "../expense-dates";
import { PageHeader, Wrap } from "../page";
import { useNewItemShortcut } from "../ui-bits";

const RANGES: [Range, string][] = [
  [3, "3 Monate"],
  [12, "1 Jahr"],
];

type View = "month" | "list";
const VIEWS = [
  ["month", "Monat", CalendarDays],
  ["list", "Liste", List],
] as const;

export function CalendarView() {
  const today = useToday();
  // "Today" is only known in the browser; until then there is nothing to calculate.
  if (!today) {
    return (
      <Wrap>
        <PageHeader title="Kalender" />
      </Wrap>
    );
  }
  return <Calendar today={today} />;
}

/** The month fills the page; the account, the selected day, a small curve and the assumptions share one narrow column. */
function Calendar({ today }: { today: Ymd }) {
  const cal = useCalendar(today);
  // Phones start with the list, which has room for names; this only runs in the browser.
  const [view, setView] = useState<View>(() => (window.matchMedia("(max-width: 640px)").matches ? "list" : "month"));
  useNewItemShortcut(() => cal.setDialog({ type: "trial", date: cal.selected < today ? today : cal.selected }));

  if (cal.payments.length === 0 && cal.variable === 0) {
    return (
      <Wrap>
        <PageHeader title="Kalender" lead="Wie viel an welchem Tag auf dem Konto sein sollte" />
        <section className="panel cal-intro">
          <h2>Noch nichts zu berechnen</h2>
          <p>Trag zuerst ein, was reinkommt und was abgeht. Danach zeigt der Kalender für jeden Tag, wie viel da sein sollte.</p>
          <Link href="/einkommen" className="btn p mt-4 w-fit">
            Einkommen eintragen <ArrowRight />
          </Link>
        </section>
      </Wrap>
    );
  }

  // The list runs as far as the month view does, into the next month.
  const listed = cal.days.filter((d) => d.date >= today && d.date >= cal.month && d.date <= cal.weeks.at(-1)![6]);
  const curve = cal.days.filter((d): d is CalendarDay & { balance: number } => d.balance !== null && d.date >= cal.from && d.date <= cal.to);

  return (
    <Wrap className="cal-wrap">
      <div className="head cal-head">
        <MonthTitle cal={cal} />
        <div className="sp" />
        <div className="seg" role="group" aria-label="Darstellung">
          {VIEWS.map(([key, label, Icon]) => (
            <button key={key} className={view === key ? "a" : ""} aria-label={label} aria-pressed={view === key} onClick={() => setView(key)}>
              <Icon size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <TrialButton cal={cal} />
      </div>
      <div className={`cal-layout ${view === "list" ? "is-list" : ""}`}>
        {view === "month" ? (
          <MonthTiles key={cal.month} cal={cal} />
        ) : (
          <section className="panel" aria-label="Liste">
            <DayList cal={cal} days={listed} />
          </section>
        )}
        <aside className="cal-side" aria-label="Details">
          <AccountCard cal={cal} />
          <DayCard cal={cal} />
          {curve.length > 1 && (
            <section className="card cal-curvecard" aria-label="Verlauf des Kontostands">
              <h2>
                Verlauf
                <div className="mini-seg" role="group" aria-label="Zeitraum">
                  {RANGES.map(([months, label]) => (
                    <button key={months} aria-pressed={cal.range === months} className={cal.range === months ? "a" : ""} onClick={() => cal.setRange(months)}>
                      {label}
                    </button>
                  ))}
                </div>
              </h2>
              <BalanceChart days={curve} selected={cal.selected} onSelect={cal.select} month={cal.month} />
            </section>
          )}
          <AssumptionsCard cal={cal} />
        </aside>
      </div>
      <CalendarDialogs cal={cal} />
    </Wrap>
  );
}

/** The shown month is the title of the page. */
function MonthTitle({ cal }: { cal: CalendarState }) {
  const step = (n: number) => cal.goToMonth(addMonths(cal.month, n));
  return (
    <div className="cal-title">
      <h1 className="h1" aria-live="polite">
        {monthYear(cal.month)}
      </h1>
      <div className="cal-nav" role="group" aria-label="Monat wechseln">
        <button aria-label="Voriger Monat" disabled={cal.month <= cal.first} onClick={() => step(-1)}>
          <ChevronLeft size={18} />
        </button>
        <button onClick={() => cal.goToMonth(cal.first)}>Heute</button>
        <button aria-label="Nächster Monat" disabled={addMonths(cal.month, 1) > cal.last} onClick={() => step(1)}>
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
