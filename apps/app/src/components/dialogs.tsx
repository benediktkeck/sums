"use client";

import { NO_AUTOFILL } from "@/lib/no-autofill";
import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { formatDate, formatEur } from "@sums/core/format";
import { INTERVAL_LABEL, newId, removeItem } from "@sums/core/model/ops";
import { contractStatus, nextDueDate } from "@sums/core/engine/schedule";
import type { Contract, Expense, Income, SavingsBucket, VariableCost } from "@sums/core/model/schema";
import { carOf, commuteFuelCost } from "@sums/core/engine/calculate";
import { Select } from "@/components/ui/select";
import { usePlan } from "./plan-provider";
import { useToday } from "./expense-dates";
import { CatDot, INTERVAL_OPTIONS, personOptions } from "./select-options";
import { ActiveCheck, ConditionSelect, Field, FormDialog, NumberInput } from "./ui-bits";

/** Dialogs to create or edit one item. On mobile they are the only way to edit amounts. */

export function ExpenseDialog({
  id,
  defaultCategoryId,
  preset,
  onClose,
}: {
  id: string | null;
  defaultCategoryId?: string | null;
  /** Prefill for a new item (examples on the empty page). */
  preset?: Partial<Pick<Expense, "name" | "categoryId" | "interval">>;
  onClose: () => void;
}) {
  const { plan, update } = usePlan();
  const existing = id ? plan.expenses.find((e) => e.id === id) : undefined;
  const [d, setD] = useState<Expense>(
    () =>
      existing ?? {
        id: newId("exp"),
        name: "",
        provider: "",
        amount: 0,
        interval: "monthly",
        categoryId: defaultCategoryId ?? plan.categories[0]?.id ?? null,
        active: true,
        condition: null,
        notes: "",
        dueDate: null,
        contract: null,
        ...preset,
      },
  );
  const set = (patch: Partial<Expense>) => setD({ ...d, ...patch });
  // While the term end is still empty the contract is a draft; it can't be saved like that.
  const [contract, setContract] = useState<(Omit<Contract, "termEnd"> & { termEnd: string }) | null>(d.contract);
  const contractIncomplete = contract != null && !ISO_DATE.test(contract.termEnd);
  const save = () => {
    const item: Expense = { ...d, name: d.name.trim(), provider: d.provider.trim(), contract: contract as Contract | null };
    update(
      (p) => {
        if (existing) p.expenses = p.expenses.map((e) => (e.id === item.id ? item : e));
        else {
          // Insert after the last item of the same category so groups stay together.
          const lastIdx = p.expenses.findLastIndex((e) => e.categoryId === item.categoryId);
          if (lastIdx < 0) p.expenses.push(item);
          else p.expenses.splice(lastIdx + 1, 0, item);
        }
      },
      { summary: existing ? `„${item.name}“ bearbeitet` : `Neue Ausgabe „${item.name}“` },
    );
    onClose();
  };
  return (
    <FormDialog
      title={existing ? "Ausgabe bearbeiten" : "Neue Ausgabe"}
      onClose={onClose}
      onSave={save}
      canSave={d.name.trim().length > 0 && !contractIncomplete}
      onDelete={
        existing
          ? () => {
              update((p) => removeItem(p, "expense", existing.id), { summary: `„${existing.name}“ gelöscht` });
              onClose();
            }
          : undefined
      }
    >
      <div className="row2">
        <Field label="Was" htmlFor="exp-name">
          <input {...NO_AUTOFILL} id="exp-name" className="field" autoFocus={!preset?.name} value={d.name} placeholder="z. B. Internet" onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Anbieter" htmlFor="exp-provider">
          <input {...NO_AUTOFILL} id="exp-provider" className="field" value={d.provider} placeholder="optional" onChange={(e) => set({ provider: e.target.value })} />
        </Field>
      </div>
      <div className="row2">
        <Field label="Betrag" htmlFor="exp-amount">
          <NumberInput id="exp-amount" className="field num" label="Betrag" autoFocus={!!preset?.name} value={d.amount} min={0} onChange={(v) => set({ amount: v })} />
        </Field>
        <Field label="Wie oft" htmlFor="exp-interval">
          <Select id="exp-interval" value={d.interval} options={INTERVAL_OPTIONS} onChange={(v) => set({ interval: v as Expense["interval"] })} />
        </Field>
      </div>
      {d.interval !== "monthly" && (
        <p className="note !mt-2 text-sav">
          Wird angespart: {formatEur(d.amount / { quarterly: 3, "half-yearly": 6, yearly: 12 }[d.interval])} pro Monat wandern in die
          Rücklagen.
        </p>
      )}
      <DueField id="exp-due" label="Fällig am" value={d.dueDate} interval={d.interval} onChange={(dueDate) => set({ dueDate })} />
      <ContractFields
        value={contract}
        onChange={setContract}
        onAdd={() => setContract({ termEnd: "", noticeAmount: 1, noticeUnit: "months", after: d.interval === "yearly" ? "yearly" : "monthly" })}
      />
      <div className="row2">
        <Field label="Kategorie" htmlFor="exp-cat">
          <Select
            id="exp-cat"
            value={d.categoryId ?? ""}
            onChange={(v) => set({ categoryId: v || null })}
            options={[
              ...plan.categories.map((c) => ({ value: c.id, label: c.name, icon: <CatDot color={c.color} /> })),
              { value: "", label: "Ohne Kategorie", icon: <CatDot color="var(--fg-3)" /> },
            ]}
          />
        </Field>
        <Field label="Aktiv">
          <ConditionSelect plan={plan} value={d.condition} onChange={(condition) => set({ condition })} />
        </Field>
      </div>
      <ActiveCheck on={d.active} onToggle={(active) => set({ active })} />
      <Field label="Notizen" htmlFor="exp-notes">
        <textarea {...NO_AUTOFILL} id="exp-notes" className="field" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </FormDialog>
  );
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Optional date of a payment; it repeats with the interval. */
function DueField({
  id,
  label,
  value,
  interval,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  interval: Expense["interval"];
  onChange: (date: string | null) => void;
}) {
  const today = useToday();
  return (
    <div className="row2">
      <Field label={label} hint="optional" htmlFor={id}>
        <input
          {...NO_AUTOFILL}
          id={id}
          type="date"
          className="field"
          value={value ?? ""}
          onChange={(e) => onChange(ISO_DATE.test(e.target.value) ? e.target.value : null)}
        />
      </Field>
      <div className="flex items-end pb-2.5">
        {value && (
          <p className="note !m-0">
            {interval === "monthly" ? `Jeden Monat am ${Number(value.slice(8))}.` : `Wiederholt sich ${INTERVAL_LABEL[interval].toLowerCase()}`}
            {interval !== "monthly" && today && <>, nächste am {formatDate(nextDueDate({ dueDate: value, interval }, today)!)}.</>}
          </p>
        )}
      </div>
    </div>
  );
}

const AFTER_OPTIONS = [
  { value: "monthly", label: "monatlich kündbar" },
  { value: "yearly", label: "verlängert sich um 1 Jahr" },
  { value: "ends", label: "endet von selbst" },
];

const NOTICE_UNIT_OPTIONS = [
  { value: "days", label: "Tage" },
  { value: "weeks", label: "Wochen" },
  { value: "months", label: "Monate" },
];

type ContractDraft = Omit<Contract, "termEnd"> & { termEnd: string };

/** Optional contract term of a fixed cost: term end, notice period and what happens afterwards. */
function ContractFields({ value, onChange, onAdd }: { value: ContractDraft | null; onChange: (c: ContractDraft | null) => void; onAdd: () => void }) {
  const today = useToday();
  if (!value) {
    return (
      <button type="button" className="btn ghost mt-3 !h-8" onClick={onAdd}>
        <CalendarClock /> Vertrag mit Laufzeit hinzufügen
      </button>
    );
  }
  const set = (patch: Partial<ContractDraft>) => onChange({ ...value, ...patch });
  const status = today && ISO_DATE.test(value.termEnd) ? contractStatus(value as Contract, today) : null;
  return (
    <div className="mt-3 rounded-lg border border-line-2 p-3" role="group" aria-label="Vertrag">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[13.5px] font-semibold">Vertrag</span>
        <button type="button" className="btn ghost !h-7 !px-2" onClick={() => onChange(null)} title="Vertragsangaben entfernen">
          <X /> Entfernen
        </button>
      </div>
      <div className="row2">
        <Field label="Laufzeit bis" htmlFor="exp-term-end">
          <input {...NO_AUTOFILL} id="exp-term-end" type="date" className="field" value={value.termEnd} onChange={(e) => set({ termEnd: e.target.value })} />
        </Field>
        <Field label="Danach" htmlFor="exp-after">
          <Select id="exp-after" value={value.after} options={AFTER_OPTIONS} onChange={(v) => set({ after: v as Contract["after"] })} />
        </Field>
      </div>
      {value.after !== "ends" && (
        <div className="row2">
          <Field label="Kündigungsfrist" htmlFor="exp-notice">
            <NumberInput
              id="exp-notice"
              className="field num"
              label="Kündigungsfrist"
              decimals={0}
              suffix=""
              min={0}
              value={value.noticeAmount}
              onChange={(v) => set({ noticeAmount: Math.max(0, Math.round(v)) })}
            />
          </Field>
          <Field label="Einheit" htmlFor="exp-notice-unit">
            <Select id="exp-notice-unit" value={value.noticeUnit} options={NOTICE_UNIT_OPTIONS} onChange={(v) => set({ noticeUnit: v as Contract["noticeUnit"] })} />
          </Field>
        </div>
      )}
      <p className="note !mb-0 !mt-2">
        {!status && "Trag ein, bis wann die Laufzeit geht."}
        {status?.kind === "deadline" && (
          <>
            Kündbar bis <b>{formatDate(status.date)}</b>, dann endet der Vertrag am {formatDate(status.termEnd)}.
          </>
        )}
        {status?.kind === "monthly" && "Die Laufzeit ist vorbei: jeden Monat kündbar."}
        {status?.kind === "runs" && <>Endet am {formatDate(status.termEnd)} von selbst, eine Kündigung ist nicht nötig.</>}
        {status?.kind === "ended" && <>Ist am {formatDate(status.termEnd)} ausgelaufen.</>}
      </p>
    </div>
  );
}

export function IncomeDialog({
  id,
  preset,
  onClose,
}: {
  id: string | null;
  preset?: Partial<Pick<Income, "label" | "personId">>;
  onClose: () => void;
}) {
  const { plan, update } = usePlan();
  const existing = id ? plan.incomes.find((e) => e.id === id) : undefined;
  const [d, setD] = useState<Income>(
    () => existing ?? { id: newId("inc"), label: "", personId: null, amount: 0, active: true, condition: null, dueDate: null, ...preset },
  );
  const set = (patch: Partial<Income>) => setD({ ...d, ...patch });
  const save = () => {
    const item = { ...d, label: d.label.trim() };
    update(
      (p) => {
        if (existing) p.incomes = p.incomes.map((e) => (e.id === item.id ? item : e));
        else p.incomes.push(item);
      },
      { summary: existing ? `Einkommen „${item.label}“ bearbeitet` : `Neues Einkommen „${item.label}“` },
    );
    onClose();
  };
  return (
    <FormDialog
      title={existing ? "Einkommen bearbeiten" : "Neues Einkommen"}
      onClose={onClose}
      onSave={save}
      canSave={d.label.trim().length > 0}
      onDelete={
        existing
          ? () => {
              update((p) => removeItem(p, "income", existing.id), { summary: `Einkommen „${existing.label}“ gelöscht` });
              onClose();
            }
          : undefined
      }
    >
      <Field label="Bezeichnung" htmlFor="inc-label">
        <input {...NO_AUTOFILL} id="inc-label" className="field" autoFocus={!preset?.label} value={d.label} placeholder="z. B. Gehalt" onChange={(e) => set({ label: e.target.value })} />
      </Field>
      <div className="row2">
        <Field label="Betrag pro Monat (netto)" htmlFor="inc-amount">
          <NumberInput id="inc-amount" className="field num" label="Betrag" autoFocus={!!preset?.label} value={d.amount} onChange={(v) => set({ amount: v })} />
        </Field>
        <Field label="Person" htmlFor="inc-person">
          <Select
            id="inc-person"
            value={d.personId ?? ""}
            onChange={(v) => set({ personId: v || null })}
            options={[{ value: "", label: "Gemeinsam / keine" }, ...personOptions(plan)]}
          />
        </Field>
      </div>
      <DueField id="inc-due" label="Kommt am" value={d.dueDate} interval="monthly" onChange={(dueDate) => set({ dueDate })} />
      <Field label="Aktiv">
        <ConditionSelect plan={plan} value={d.condition} onChange={(condition) => set({ condition })} />
      </Field>
      <ActiveCheck on={d.active} onToggle={(active) => set({ active })} hint="Szenarien können es zusätzlich ein- oder ausschalten" />
    </FormDialog>
  );
}

export function VariableDialog({ id, preset, onClose }: { id: string | null; preset?: { label: string }; onClose: () => void }) {
  const { plan, update } = usePlan();
  const existing = id ? plan.variableCosts.find((e) => e.id === id) : undefined;
  const [d, setD] = useState<VariableCost>(
    () => existing ?? { id: newId("var"), label: "", kind: "fixed", amount: 0, active: true, condition: null, ...preset },
  );
  const save = () => {
    const item = { ...d, label: d.label.trim() };
    update(
      (p) => {
        if (existing) p.variableCosts = p.variableCosts.map((e) => (e.id === item.id ? item : e));
        else p.variableCosts.push(item);
      },
      { summary: existing ? `„${item.label}“ bearbeitet` : `Neue variable Kosten „${item.label}“` },
    );
    onClose();
  };
  const person = d.kind === "commute-fuel" ? plan.persons.find((p) => p.id === d.personId) : undefined;
  const canSave = d.label.trim().length > 0 && (d.kind === "fixed" || !!person);
  return (
    <FormDialog
      title={existing ? "Variable Kosten bearbeiten" : "Neue variable Kosten"}
      onClose={onClose}
      onSave={save}
      canSave={canSave}
      onDelete={
        existing
          ? () => {
              update((p) => removeItem(p, "variable", existing.id), { summary: `„${existing.label}“ gelöscht` });
              onClose();
            }
          : undefined
      }
    >
      {/* Commute fuel is an optional module; an existing fuel line stays editable either way. */}
      {(plan.settings.commute || d.kind === "commute-fuel") && (
        <Field label="Art">
          <div className="seg w-fit">
            <button
              type="button"
              className={d.kind === "fixed" ? "a" : ""}
              onClick={() => setD({ id: d.id, label: d.label, active: d.active, condition: d.condition, kind: "fixed", amount: 0 })}
            >
              Fester Betrag
            </button>
            <button
              type="button"
              className={d.kind === "commute-fuel" ? "a" : ""}
              onClick={() => {
                const p = plan.persons[0];
                setD({
                  id: d.id,
                  label: d.label || (p ? `Tanken ${p.name}` : "Tanken"),
                  active: d.active,
                  condition: d.condition,
                  kind: "commute-fuel",
                  personId: p?.id ?? "",
                });
              }}
            >
              Tankkosten Arbeitsweg
            </button>
          </div>
        </Field>
      )}
      <Field label="Bezeichnung" htmlFor="var-label">
        <input {...NO_AUTOFILL} id="var-label" className="field" autoFocus={!preset?.label} value={d.label} placeholder="z. B. Lebensmittel" onChange={(e) => setD({ ...d, label: e.target.value })} />
      </Field>
      {d.kind === "fixed" ? (
        <Field label="Betrag pro Monat" htmlFor="var-amount">
          <NumberInput id="var-amount" className="field num" label="Betrag" autoFocus={!!preset?.label} value={d.amount} min={0} onChange={(v) => setD({ ...d, amount: v })} />
        </Field>
      ) : (
        <>
          <Field label="Person" htmlFor="var-person">
            <Select
              id="var-person"
              value={d.personId}
              onChange={(v) => setD({ ...d, personId: v })}
              placeholder="Zuerst eine Person anlegen"
              disabled={plan.persons.length === 0}
              options={personOptions(plan)}
            />
          </Field>
          {person && (
            <p className="note">
              Berechnet aus Bürotagen und Arbeitsweg der Person und dem Verbrauch ihres Autos: derzeit{" "}
              <b className="n text-fg">{formatEur(commuteFuelCost(person, carOf(plan, person), plan.settings))}</b> pro Monat.
            </p>
          )}
        </>
      )}
      <Field label="Aktiv">
        <ConditionSelect plan={plan} value={d.condition} onChange={(condition) => setD({ ...d, condition })} />
      </Field>
    </FormDialog>
  );
}

export function SavingsDialog({ id, preset, onClose }: { id: string | null; preset?: { name: string }; onClose: () => void }) {
  const { plan, update } = usePlan();
  const existing = id ? plan.savings.find((e) => e.id === id) : undefined;
  const [d, setD] = useState<SavingsBucket>(
    () => existing ?? { id: newId("sav"), name: "", amount: 0, active: true, condition: null, accountId: null, dueDate: null, ...preset },
  );
  const save = () => {
    const item = { ...d, name: d.name.trim() };
    update(
      (p) => {
        if (existing) p.savings = p.savings.map((e) => (e.id === item.id ? item : e));
        else p.savings.push(item);
      },
      { summary: existing ? `Rücklage „${item.name}“ bearbeitet` : `Neue Rücklage „${item.name}“` },
    );
    onClose();
  };
  return (
    <FormDialog
      title={existing ? "Rücklage bearbeiten" : "Neue Rücklage"}
      onClose={onClose}
      onSave={save}
      canSave={d.name.trim().length > 0}
      onDelete={
        existing
          ? () => {
              update((p) => removeItem(p, "savings", existing.id), { summary: `Rücklage „${existing.name}“ gelöscht` });
              onClose();
            }
          : undefined
      }
    >
      <div className="row2">
        <Field label="Name" htmlFor="sav-name">
          <input {...NO_AUTOFILL} id="sav-name" className="field" autoFocus={!preset?.name} value={d.name} placeholder="z. B. Notgroschen" onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Field label="Betrag pro Monat" htmlFor="sav-amount">
          <NumberInput id="sav-amount" className="field num" label="Betrag" autoFocus={!!preset?.name} value={d.amount} min={0} onChange={(v) => setD({ ...d, amount: v })} />
        </Field>
      </div>
      <DueField id="sav-due" label="Geht raus am" value={d.dueDate} interval="monthly" onChange={(dueDate) => setD({ ...d, dueDate })} />
      <div className="row2">
        <Field label="Aktiv">
          <ConditionSelect plan={plan} value={d.condition} onChange={(condition) => setD({ ...d, condition })} />
        </Field>
        <Field label="Überweisen auf" htmlFor="sav-account">
          <Select
            id="sav-account"
            value={d.accountId ?? ""}
            onChange={(v) => setD({ ...d, accountId: v || null })}
            options={[
              { value: "", label: "Kein Sparkonto" },
              ...plan.accounts.map((a) => ({ value: a.id, label: a.name || "(ohne Namen)", icon: <CatDot color={a.color} /> })),
            ]}
          />
        </Field>
      </div>
    </FormDialog>
  );
}
