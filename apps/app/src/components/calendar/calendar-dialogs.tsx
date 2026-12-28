"use client";

import { useState } from "react";
import { NO_AUTOFILL } from "@/lib/no-autofill";
import { formatDate, formatDelta } from "@sums/core/format";
import { monthlyEquivalent } from "@sums/core/engine/calculate";
import { nextDates, undatedCosts, type Payment } from "@sums/core/engine/calendar";
import { daysInMonthOf, nextDueDate, type Ymd } from "@sums/core/engine/schedule";
import { INTERVAL_LABEL, newId } from "@sums/core/model/ops";
import { DatePicker } from "@/components/ui/date-picker";
import { usePlan } from "../plan-provider";
import { Field, FormDialog, NumberInput } from "../ui-bits";
import { amountTone, dayOf, longDate, monthShort, rhythm, yearOf } from "./labels";
import type { CalendarState } from "./use-calendar";

export function CalendarDialogs({ cal }: { cal: CalendarState }) {
  const { dialog } = cal;
  const close = () => cal.setDialog(null);
  if (!dialog) return null;
  if (dialog.type === "dates") return <DatesDialog cal={cal} onClose={close} />;
  if (dialog.type === "everyday") return <EverydayDialog cal={cal} onClose={close} />;
  if (dialog.type === "trial") return <TrialDialog key={dialog.id ?? "new"} cal={cal} id={dialog.id} date={dialog.date} onClose={close} />;
  const payment = cal.payments.find((p) => p.key === dialog.key);
  return payment ? <PaymentDialog key={payment.key} cal={cal} payment={payment} onClose={close} /> : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Picks the day of the month, and for non-monthly payments also the month of the next one. */
function DuePicker({ payment, value, today, onChange }: { payment: Payment; value: Ymd | null; today: Ymd; onChange: (date: Ymd) => void }) {
  const monthly = payment.interval === "monthly";
  const year = yearOf(today);
  const next = value && nextDueDate({ interval: payment.interval, dueDate: value }, today);
  const day = value ? dayOf(value) : null;
  const month = Number((next ?? today).slice(5, 7));
  const on = (m: number, d: number): Ymd => {
    const last = daysInMonthOf(`${year}-${pad(m)}-01`);
    return `${year}-${pad(m)}-${pad(Math.min(d, last))}`;
  };
  // January has 31 days, so every day of a monthly payment can be stored there.
  const days = monthly ? 31 : daysInMonthOf(on(month, 1));
  return (
    <>
      {!monthly && (
        <div className="cal-months" role="group" aria-label="Monat der nächsten Zahlung">
          {Array.from({ length: 12 }, (_, i) => (
            <button key={i} type="button" aria-pressed={!!value && month === i + 1} onClick={() => onChange(on(i + 1, day ?? 1))}>
              {monthShort(on(i + 1, 1))}
            </button>
          ))}
        </div>
      )}
      <div className="cal-daypick" role="group" aria-label="Tag im Monat">
        {Array.from({ length: days }, (_, i) => (
          <button key={i} type="button" aria-pressed={day === i + 1} onClick={() => onChange(on(monthly ? 1 : month, i + 1))}>
            {i + 1}
          </button>
        ))}
      </div>
    </>
  );
}

function PaymentDialog({ cal, payment, onClose }: { cal: CalendarState; payment: Payment; onClose: () => void }) {
  const [due, setDue] = useState(payment.dueDate);
  const next = nextDates({ ...payment, dueDate: due }, cal.today, 3);
  return (
    <FormDialog
      title={payment.name || "(ohne Namen)"}
      onClose={onClose}
      onSave={() => {
        cal.setDate(payment, due);
        onClose();
      }}
      extra={
        <button type="button" className="btn ghost mr-auto" disabled={!due} onClick={() => setDue(null)}>
          Ohne Termin
        </button>
      }
    >
      <p className="flex justify-between gap-3 text-fg-3">
        {INTERVAL_LABEL[payment.interval]}
        <b className={`n font-semibold whitespace-nowrap ${amountTone(payment.amount) || "text-fg"}`}>{formatDelta(payment.amount)}</b>
      </p>
      <p className="lbl">{payment.kind === "income" ? "Kommt am" : "Fällig am"}</p>
      <DuePicker payment={payment} value={due} today={cal.today} onChange={setDue} />
      <p className="note">
        {due ? (
          <>
            Nächste Termine: <b className="text-fg">{next.map((d) => (payment.interval === "monthly" ? formatDate(d, cal.today) : formatDate(d))).join(" · ")}</b>
            {payment.interval === "monthly" && dayOf(due) > 28 && (
              <>
                <br />
                In kürzeren Monaten am letzten Tag.
              </>
            )}
          </>
        ) : payment.amount > 0 ? (
          "Ohne Termin fehlt dieses Geld im Kontostand."
        ) : (
          "Ohne Termin zählt der Betrag zum Alltag, der jeden Montag für die Woche abgezogen wird."
        )}
      </p>
    </FormDialog>
  );
}

/** Explains the weekly booking: which costs without a date it adds up. */
function EverydayDialog({ cal, onClose }: { cal: CalendarState; onClose: () => void }) {
  const { plan, result } = usePlan();
  const undated = undatedCosts(cal.payments);
  const parts = [
    ...plan.variableCosts.map((v) => ({ key: v.id, name: v.label, amount: -(result.variable.items[v.id] ?? 0) })),
    ...undated.map((p) => ({ key: p.key, name: p.name, amount: monthlyEquivalent(p.amount, p.interval) })),
  ].filter((p) => Math.abs(p.amount) >= 0.005);
  const perMonth = parts.reduce((sum, p) => sum + p.amount, 0);
  return (
    <FormDialog
      title="Alltag"
      onClose={onClose}
      cancelLabel="Schließen"
      extra={
        undated.length > 0 && (
          <button type="button" className="btn ghost mr-auto" onClick={() => cal.setDialog({ type: "dates" })}>
            Termine eintragen
          </button>
        )
      }
    >
      <p className="note !mt-0 !mb-3">
        Für Einkäufe, Tanken und Ähnliches gibt es keinen festen Tag. Deshalb zieht der Kalender jeden Montag ab, was die Woche bis Sonntag laut Plan kostet.
      </p>
      <div className="cal-pays">
        {parts.map((p) => (
          <div className="cal-pay" key={p.key}>
            <span>{p.name || "(ohne Namen)"}</span>
            <b className={`n ${amountTone(p.amount)}`}>{formatDelta(p.amount)}</b>
          </div>
        ))}
        <div className="cal-pay">
          <span className="font-semibold">Pro Monat</span>
          <b className={`n !font-semibold ${amountTone(perMonth)}`}>{formatDelta(perMonth)}</b>
        </div>
      </div>
    </FormDialog>
  );
}

/** Walks through the payments without a date. */
function DatesDialog({ cal, onClose }: { cal: CalendarState; onClose: () => void }) {
  // Keep the rows that were undated on opening, so they don't vanish while working through them.
  const [keys] = useState(() => cal.payments.filter((p) => !p.dueDate).map((p) => p.key));
  const [open, setOpen] = useState<string | null>(null);
  const rows = cal.payments.filter((p) => keys.includes(p.key));
  const active = open ?? rows.find((p) => !p.dueDate)?.key;
  return (
    <FormDialog title="Termine eintragen" onClose={onClose} cancelLabel="Fertig">
      <p className="note !mt-0 !mb-3">Tag antippen, dann geht es mit der nächsten Zahlung weiter. Offene Ausgaben zählen zum Alltag, offene Einnahmen fehlen im Kontostand.</p>
      {rows.map((p) => (
        <div className="cal-duerow" key={p.key}>
          <button type="button" className="cal-duehead" aria-expanded={active === p.key} onClick={() => setOpen(active === p.key ? "" : p.key)}>
            <span>{p.name || "(ohne Namen)"}</span>
            <small className={p.dueDate ? "text-pos" : ""}>{rhythm(p, cal.today)}</small>
            <b className={`n ${amountTone(p.amount)}`}>{formatDelta(p.amount)}</b>
          </button>
          {active === p.key && (
            <DuePicker
              payment={p}
              value={p.dueDate}
              today={cal.today}
              onChange={(date) => {
                cal.setDate(p, date, { quiet: true });
                // A month alone is not the whole date yet, so a non-monthly row stays open.
                setOpen(p.interval === "monthly" ? null : p.key);
              }}
            />
          )}
        </div>
      ))}
    </FormDialog>
  );
}

function TrialDialog({ cal, id, date, onClose }: { cal: CalendarState; id?: string; date: Ymd; onClose: () => void }) {
  const existing = cal.trials.find((t) => t.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [amount, setAmount] = useState(Math.abs(existing?.amount ?? 0));
  const [incoming, setIncoming] = useState((existing?.amount ?? 0) > 0);
  const [when, setWhen] = useState<string>(existing?.date ?? date);
  const valid = amount > 0 && when >= cal.today && when <= cal.last;
  const save = () => {
    const trial = { id: existing?.id ?? newId("trial"), name: name.trim() || "Testbuchung", amount: incoming ? amount : -amount, date: when };
    cal.setTrials(existing ? cal.trials.map((t) => (t.id === trial.id ? trial : t)) : [...cal.trials, trial], `${trial.name} am ${longDate(when)} eingeplant`);
    cal.select(when);
    onClose();
  };
  return (
    <FormDialog
      title={existing ? "Testbuchung bearbeiten" : "Was wäre, wenn …"}
      onClose={onClose}
      onSave={save}
      canSave={valid}
      saveLabel={existing ? "Speichern" : "Ausprobieren"}
      onDelete={
        existing
          ? () => {
              cal.setTrials(
                cal.trials.filter((t) => t.id !== existing.id),
                `${existing.name} entfernt`,
              );
              onClose();
            }
          : undefined
      }
    >
      <div className="seg cal-seg-wide" role="group" aria-label="Richtung">
        <button type="button" aria-pressed={!incoming} className={incoming ? "" : "a"} onClick={() => setIncoming(false)}>
          Ausgabe
        </button>
        <button type="button" aria-pressed={incoming} className={incoming ? "a" : ""} onClick={() => setIncoming(true)}>
          Einnahme
        </button>
      </div>
      <Field label="Bezeichnung" hint="optional" htmlFor="trial-name">
        <input {...NO_AUTOFILL} id="trial-name" className="field" value={name} placeholder="z. B. Waschmaschine" onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="row2">
        <Field label="Betrag" htmlFor="trial-amount">
          <NumberInput id="trial-amount" className="field num" label="Betrag" min={0} value={amount} onChange={setAmount} />
        </Field>
        <Field label="Datum" htmlFor="trial-date">
          <DatePicker id="trial-date" label="Datum" min={cal.today} max={cal.last} value={when} onChange={(date) => date && setWhen(date)} />
        </Field>
      </div>
    </FormDialog>
  );
}
