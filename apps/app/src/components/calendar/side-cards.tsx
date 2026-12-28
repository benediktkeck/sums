"use client";

import { useState } from "react";
import { ArrowRight, CalendarPlus, ChevronRight, CircleAlert, FlaskConical, Pencil, TrendingDown } from "lucide-react";
import { formatAmount, formatDelta, formatEur, parseAmount } from "@sums/core/format";
import { monthlyEquivalent } from "@sums/core/engine/calculate";
import { dayTone, lowestDay, undatedIncome } from "@sums/core/engine/calendar";
import { addDays } from "@sums/core/engine/schedule";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import { usePlan } from "../plan-provider";
import { ScenarioCard } from "../scenarios";
import { Op } from "../ui-bits";
import { PaymentRow } from "./day-list";
import { longDate, monthName, monthOf, shortDate, wholeEur } from "./labels";
import type { CalendarState } from "./use-calendar";

/** Opens an empty trial booking for the selected day, or for today when that day is over. */
export function TrialButton({ cal }: { cal: CalendarState }) {
  return (
    <button className="btn p cal-try" aria-label="Buchung ausprobieren" onClick={() => cal.setDialog({ type: "trial", date: cal.selected < cal.today ? cal.today : cal.selected })}>
      <FlaskConical /> <span>Buchung ausprobieren</span>
    </button>
  );
}

/** What is in the account today. Everything is calculated from it; an emptied field forgets it again. */
function BalanceInput({ cal }: { cal: CalendarState }) {
  const [text, setText] = useState<string | null>(null);
  const known = cal.todayBalance;
  const editable = known === null ? "" : formatAmount(known).replace(/\./g, "");
  const value = text === null ? known : parseAmount(text);
  const invalid = text !== null && text.trim() !== "" && value === null;
  const commit = () => {
    // Untouched text must not turn a balance that was carried forward into an entered one.
    if (text !== null && text !== editable && !invalid) cal.setBalance(value);
    setText(null);
  };
  return (
    <div className={`cal-start ${known === null ? "blank" : ""}`}>
      <input
        {...NO_AUTOFILL}
        className={`n ${invalid ? "invalid" : ""}`}
        aria-label="Kontostand heute in Euro"
        aria-invalid={invalid}
        inputMode="decimal"
        placeholder="0,00 €"
        value={text ?? (known === null ? "" : formatEur(known))}
        onFocus={(e) => {
          setText(editable);
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setText(null);
        }}
      />
      {known === null ? (
        // Leaving the field already saves; the button gives the tap somewhere to go.
        <button className="cal-go" aria-label="Kontostand übernehmen">
          <ArrowRight size={18} />
        </button>
      ) : (
        <Pencil size={15} aria-hidden />
      )}
    </div>
  );
}

/** The account as a sum, built like "Was bleibt übrig?"; in the current month only what is still ahead. */
export function AccountCard({ cal }: { cal: CalendarState }) {
  const days = cal.days.filter((d) => monthOf(d.date) === monthOf(cal.month));
  const current = cal.month === cal.first;
  const ahead = days.flatMap((d) => (d.date > cal.today ? d.events : d.date === cal.today ? d.events.filter((e) => e.kind === "trial") : []));
  const incoming = ahead.reduce((sum, e) => sum + Math.max(0, e.amount), 0);
  const outgoing = ahead.reduce((sum, e) => sum - Math.min(0, e.amount), 0);
  const before = current ? null : (cal.days.find((d) => d.date === addDays(cal.month, -1))?.balance ?? null);
  const end = days.at(-1)?.balance ?? null;
  const low = lowestDay(days);
  return (
    <section className={`card cal-account ${cal.balance ? "" : "ask"}`} aria-label="Konto">
      <h2>
        Kontostand heute
        {cal.balance && cal.balance.date < cal.today && <small title="Seitdem nach Plan weitergerechnet">Stand vom {shortDate(cal.balance.date)}</small>}
      </h2>
      <BalanceInput cal={cal} />
      <div className="calc">
        {before !== null && (
          <div className="cl">
            <Op />
            <span className="k">Anfang {monthName(cal.month)}</span>
            <span className="v n">{formatEur(before)}</span>
          </div>
        )}
        <div className="cl">
          <Op op="+" color="var(--pos)" />
          <span className="k">{current ? "Kommt noch" : "Kommt rein"}</span>
          <span className="v n">{formatEur(incoming)}</span>
        </div>
        <div className="cl">
          <Op op="−" color="var(--s-fixed)" />
          <span className="k">{current ? "Geht noch ab" : "Geht ab"}</span>
          <span className="v n">{formatEur(outgoing)}</span>
        </div>
        {end !== null && (
          <div className="cl res">
            <Op op="=" />
            <span className="k">Ende {monthName(cal.month)}</span>
            <span className={`v n ${end < -0.005 ? "text-neg" : ""}`}>{formatEur(end)}</span>
          </div>
        )}
      </div>
      {low && (
        <button className={`cal-lowest ${dayTone(low)}`} onClick={() => cal.select(low.date)}>
          <TrendingDown size={16} />
          <span>
            Tiefster Stand <small>{shortDate(low.date)}</small>
          </span>
          <b className="n">{wholeEur(low.balance)}</b>
        </button>
      )}
    </section>
  );
}

/** Everything about one day: planned balance, what is set aside, and the payments. */
export function DayCard({ cal }: { cal: CalendarState }) {
  const d = cal.day;
  const tone = dayTone(d);
  const free = d.balance === null ? 0 : d.balance - d.reserved;
  const isToday = d.date === cal.today;
  // Today's balance is the big number of the account card, unless a trial booking changes it.
  const repeated = isToday && d.balance === cal.todayBalance;
  return (
    <section className="card cal-day" aria-live="polite" aria-label="Ausgewählter Tag">
      <h2 className="!justify-start">
        {longDate(d.date)}
        {isToday && <span className="tag brand">heute</span>}
      </h2>
      {d.balance !== null && (
        <>
          {!repeated && <div className={`cal-big n ${tone}`}>{formatEur(d.balance)}</div>}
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
      {d.events.length > 0 && (
        <div className="cal-pays">
          {d.events.map((e) => (
            <PaymentRow key={e.key} cal={cal} event={e} date={d.date} />
          ))}
        </div>
      )}
    </section>
  );
}

/** What the forecast assumes: scenarios, trial bookings and payments still without a date. */
export function AssumptionsCard({ cal }: { cal: CalendarState }) {
  const { plan } = usePlan();
  const undated = cal.payments.filter((p) => !p.dueDate).length;
  const missing = undatedIncome(cal.payments).reduce((sum, p) => sum + monthlyEquivalent(p.amount, p.interval), 0);
  if (cal.trials.length === 0 && plan.switches.length === 0 && undated === 0) return null;
  return (
    <section className="card cal-base" aria-label="Grundlage">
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
        </div>
      )}
      {undated > 0 && (
        <button className="cal-undated" onClick={() => cal.setDialog({ type: "dates" })}>
          <CalendarPlus size={17} />
          <span>
            {undated} {undated === 1 ? "Zahlung" : "Zahlungen"} ohne Termin
            {missing > 0 && <small>{formatDelta(missing)} im Monat fehlen im Kontostand</small>}
          </span>
          <ChevronRight size={16} />
        </button>
      )}
    </section>
  );
}
