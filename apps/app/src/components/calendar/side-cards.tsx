"use client";

import { useState } from "react";
import { CalendarPlus, ChevronRight, CircleAlert, FlaskConical } from "lucide-react";
import { formatDate, formatEur } from "@sums/core/format";
import { dayTone } from "@sums/core/engine/calendar";
import { usePlan } from "../plan-provider";
import { ScenarioCard } from "../scenarios";
import { NumberInput } from "../ui-bits";
import { PaymentRow } from "./day-list";
import { longDate, shortDate } from "./labels";
import type { CalendarState } from "./use-calendar";

/** Opens an empty trial booking for the selected day, or for today when that day is over. */
export function TrialButton({ cal, className = "" }: { cal: CalendarState; className?: string }) {
  return (
    <button className={`btn ${className}`} onClick={() => cal.setDialog({ type: "trial", date: cal.selected < cal.today ? cal.today : cal.selected })}>
      <FlaskConical /> Buchung ausprobieren
    </button>
  );
}

/** Everything about one day: planned balance, what is set aside, and the payments. */
export function DayCard({ cal }: { cal: CalendarState }) {
  const d = cal.day;
  const tone = dayTone(d);
  const free = d.balance === null ? 0 : d.balance - d.reserved;
  // Today's payments are part of a balance that was entered today.
  const included = d.date === cal.today && cal.balance?.date === cal.today;
  return (
    <section className="card cal-day" aria-live="polite" aria-label="Ausgewählter Tag">
      <h2 className="!justify-start">
        {longDate(d.date)}
        {d.date === cal.today && <span className="tag brand">heute</span>}
      </h2>
      {d.balance === null ? (
        <p className="note !mt-2">{d.date < cal.today ? "Schon vorbei. Der Stand wird ab heute gerechnet." : "Trag den Kontostand ein, dann steht hier, wie viel da sein sollte."}</p>
      ) : (
        <>
          <div className={`cal-big n ${tone}`}>{formatEur(d.balance)}</div>
          <p className="cal-sub">sollten abends auf dem Konto sein</p>
          <div className="cal-split">
            <p className="k-savings">
              <i className="cal-dot" />
              Rücklage für Rechnungen
              <b className="n">{formatEur(d.reserved)}</b>
            </p>
            <p className="k-rest">
              <i className="cal-dot" />
              Darüber hinaus da
              <b className={`n ${free < -0.005 ? "text-neg" : ""}`}>{formatEur(free)}</b>
            </p>
          </div>
          {tone && (
            <p className={`cal-alert ${tone}`}>
              <CircleAlert size={16} />
              {tone === "bad" ? "Das Konto wäre im Minus." : "Du würdest Geld ausgeben, das für andere Rechnungen gedacht ist."}
            </p>
          )}
        </>
      )}
      <div className="cal-pays">
        {d.events.map((e) => (
          <PaymentRow key={e.key} cal={cal} event={e} date={d.date} />
        ))}
        {!included && d.events.length === 0 && <p className="note !mt-2">Keine Zahlung an diesem Tag.</p>}
        {included && <p className="note !mt-2">Was heute abgeht oder ankommt, steckt schon im eingetragenen Stand.</p>}
      </div>
      <TrialButton cal={cal} className="mt-3.5 w-full" />
    </section>
  );
}

/** Asks for the balance everything else is calculated from. */
export function BalanceIntro({ cal }: { cal: CalendarState }) {
  const [amount, setAmount] = useState(0);
  return (
    <section className="panel cal-intro">
      <h2>Wie viel ist heute auf dem Konto?</h2>
      <p>Von diesem Stand aus rechnet der Kalender jeden Tag weiter: Zahlungen an ihrem Termin, den Alltag jeden Montag für die ganze Woche.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          cal.setBalance(amount);
        }}
      >
        <NumberInput className="field num" label="Kontostand heute" value={amount} onChange={setAmount} />
        <button type="submit" className="btn p">
          Kalender berechnen
        </button>
      </form>
      <p className="note">Gemeint ist das Konto, über das alles läuft, samt Geld, das du dort für Jahresrechnungen liegen lässt.</p>
    </section>
  );
}

/** What the calendar is calculated from: balance, scenarios, trial bookings and payments still without a date. */
export function BaseCard({ cal }: { cal: CalendarState }) {
  const { plan } = usePlan();
  const undated = cal.payments.filter((p) => !p.dueDate).length;
  if (!cal.balance && cal.trials.length === 0 && plan.switches.length === 0 && undated === 0) return null;
  return (
    <section className="card cal-base" aria-label="Grundlage">
      {cal.balance && (
        <div>
          <h2>Kontostand heute</h2>
          <NumberInput className="field cal-start" label="Kontostand heute" value={cal.todayBalance ?? cal.balance.amount} onChange={(v) => cal.setBalance(v)} />
          <p className="note !mt-2">
            {cal.balance.date < cal.today && <>Aus dem Stand vom {formatDate(cal.balance.date)} nach Plan weitergerechnet. </>}
            Weicht dein echtes Konto ab, trag den Stand neu ein.
          </p>
        </div>
      )}
      {plan.switches.length > 0 && (
        <div>
          <ScenarioCard bare />
        </div>
      )}
      {cal.trials.length > 0 && (
        <div>
          <h2>Testbuchungen</h2>
          <div className="cal-pays !mt-1 !border-t-0">
            {cal.trials.map((t) => (
              <PaymentRow key={t.id} cal={cal} date={t.date} event={{ key: t.id, name: `${t.name}, ${shortDate(t.date)}`, kind: "trial", amount: t.amount, interval: null }} />
            ))}
          </div>
          <p className="note !mt-1">Nur in diesem Browser, dein Plan bleibt unverändert.</p>
        </div>
      )}
      {undated > 0 && (
        <button className="cal-undated" onClick={() => cal.setDialog({ type: "dates" })}>
          <CalendarPlus size={17} />
          <span>
            {undated} {undated === 1 ? "Zahlung" : "Zahlungen"} ohne Termin
          </span>
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  );
}
