"use client";

import * as React from "react";
import { Dialog, Popover } from "radix-ui";
import { DayPicker } from "react-day-picker";
import { de } from "react-day-picker/locale";
import { CalendarDays, ChevronDownIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDate, parseDate } from "@sums/core/format";
import { todayYmd, type Ymd } from "@sums/core/engine/schedule";
import { NO_AUTOFILL } from "@/lib/no-autofill";

const toDate = (ymd: Ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toYmd = todayYmd;
const inMonth = (year: number, month: number) => new Date(year, month, 1);

const monthTitle = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });
const monthShort = new Intl.DateTimeFormat("de-DE", { month: "short" });
const monthLong = new Intl.DateTimeFormat("de-DE", { month: "long" });

const TOUCH = "(pointer: coarse)";
const onTouchChange = (callback: () => void) => {
  const query = window.matchMedia(TOUCH);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
};
const useTouch = () => React.useSyncExternalStore(onTouchChange, () => window.matchMedia(TOUCH).matches, () => false);

type Props = {
  value: Ymd | null;
  /** `null` only with `clearable`. */
  onChange: (date: Ymd | null) => void;
  /** Names the field in the sheet on touch devices. */
  label: string;
  id?: string;
  min?: Ymd;
  max?: Ymd;
  clearable?: boolean;
};

/**
 * Date field. With a mouse: type the date or pick it in a popover. On touch
 * devices the field opens a sheet with large targets and no keyboard.
 */
export function DatePicker(props: Props) {
  return useTouch() ? <SheetPicker {...props} /> : <PopoverPicker {...props} />;
}

function PopoverPicker({ value, onChange, label, id, min, max, clearable }: Props) {
  const [open, setOpen] = React.useState(false);
  /** Goes up when the focus should move into the calendar; 0 leaves it in the text field. */
  const [focusDays, setFocusDays] = React.useState(0);
  /** What is being typed; null shows the value. */
  const [text, setText] = React.useState<string | null>(null);
  const anchor = React.useRef<HTMLDivElement>(null);
  const input = React.useRef<HTMLInputElement>(null);

  const read = (raw: string): Ymd | null => {
    const date = parseDate(raw, todayYmd());
    return date && (!min || date >= min) && (!max || date <= max) ? date : null;
  };
  /** Takes over the typed text; false when it is not a usable date. */
  const commit = (): boolean => {
    if (text === null) return true;
    const empty = text.trim() === "";
    const date = read(text);
    if (!date && !(empty && clearable)) return false;
    setText(null);
    if (date !== value) onChange(date);
    return true;
  };
  const openDays = () => {
    setFocusDays((n) => n + 1);
    setOpen(true);
  };
  const pick = (date: Ymd | null) => {
    setText(null);
    onChange(date);
    setOpen(false);
    input.current?.focus();
  };

  const invalid = text !== null && text.trim() !== "" && !read(text);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <div ref={anchor} className="field dp-field" data-open={open || undefined}>
          <input
            {...NO_AUTOFILL}
            ref={input}
            id={id}
            value={text ?? (value ? formatDate(value) : "")}
            placeholder="TT.MM.JJJJ"
            aria-invalid={invalid || undefined}
            onClick={() => {
              if (open) return;
              setFocusDays(0);
              setOpen(true);
            }}
            onChange={(e) => {
              const raw = e.target.value;
              setText(raw);
              // A date with the full year is final, so what depends on it updates while typing.
              const date = /\d{4}\s*$/.test(raw) ? read(raw) : null;
              if (date && date !== value) onChange(date);
            }}
            onBlur={() => {
              if (!commit()) setText(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                commit();
                openDays();
              } else if (e.key === "Enter") {
                // Enter submits the dialog, but not with a date that would be dropped silently.
                if (!commit()) e.preventDefault();
                else setOpen(false);
              }
            }}
          />
          <button type="button" className="dp-open" aria-label={`${label}: Kalender öffnen`} aria-expanded={open} onClick={() => (open ? setOpen(false) : openDays())}>
            <CalendarDays />
          </button>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          className="dp"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={() => input.current?.focus()}
          onInteractOutside={(e) => {
            if (anchor.current?.contains(e.target as Node)) e.preventDefault();
          }}
        >
          <Calendar key={`${focusDays}:${value}`} value={value} min={min} max={max} clearable={clearable} autoFocus={focusDays > 0} onPick={pick} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function SheetPicker({ value, onChange, label, id, min, max, clearable }: Props) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" id={id} className="field dp-field" aria-label={`${label}: ${value ? formatDate(value) : "kein Datum"}`}>
          {value ? <span>{formatDate(value)}</span> : <span className="text-fg-3">Datum wählen</span>}
          <CalendarDays />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dp-overlay" />
        <Dialog.Content className="dp dp-sheet" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
          <Dialog.Title className="dp-title">{label}</Dialog.Title>
          <Calendar
            value={value}
            min={min}
            max={max}
            clearable={clearable}
            autoFocus
            onPick={(date) => {
              onChange(date);
              setOpen(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** One month of days; the title switches to the months of a year, for dates further away. */
function Calendar({
  value,
  min,
  max,
  clearable,
  autoFocus,
  onPick,
}: Pick<Props, "value" | "min" | "max" | "clearable"> & { autoFocus: boolean; onPick: (date: Ymd | null) => void }) {
  const today = todayYmd();
  const [month, setMonth] = React.useState(() => {
    const date = toDate(value ?? (min && today < min ? min : max && today > max ? max : today));
    return inMonth(date.getFullYear(), date.getMonth());
  });
  const [byMonth, setByMonth] = React.useState(false);
  const year = month.getFullYear();
  const allowed = (from: Date, to: Date) => (!min || toYmd(to) >= min) && (!max || toYmd(from) <= max);
  const monthAllowed = (y: number, m: number) => allowed(inMonth(y, m), new Date(y, m + 1, 0));

  const step = (by: number) => (byMonth ? inMonth(year + by, month.getMonth()) : inMonth(year, month.getMonth() + by));
  const canStep = (by: number) => {
    const to = step(by);
    return byMonth ? allowed(inMonth(to.getFullYear(), 0), new Date(to.getFullYear(), 11, 31)) : monthAllowed(to.getFullYear(), to.getMonth());
  };
  const unit = byMonth ? "Jahr" : "Monat";
  const todayAllowed = (!min || today >= min) && (!max || today <= max);

  return (
    <>
      <div className="dp-head">
        <button type="button" className="dp-caption" aria-expanded={byMonth} title="Monat und Jahr wählen" onClick={() => setByMonth(!byMonth)}>
          <span aria-live="polite">{byMonth ? year : monthTitle.format(month)}</span>
          <ChevronDownIcon />
        </button>
        <button type="button" className="dp-nav" aria-label={`${unit} zurück`} disabled={!canStep(-1)} onClick={() => setMonth(step(-1))}>
          <ChevronLeft />
        </button>
        <button type="button" className="dp-nav" aria-label={`${unit} vor`} disabled={!canStep(1)} onClick={() => setMonth(step(1))}>
          <ChevronRight />
        </button>
      </div>
      {byMonth ? (
        <div className="dp-months">
          {Array.from({ length: 12 }, (_, m) => {
            const date = inMonth(year, m);
            const ymd = toYmd(date).slice(0, 7);
            return (
              <button
                key={m}
                type="button"
                aria-label={monthLong.format(date)}
                aria-pressed={value?.slice(0, 7) === ymd}
                data-today={today.slice(0, 7) === ymd || undefined}
                disabled={!monthAllowed(year, m)}
                onClick={() => {
                  setMonth(date);
                  setByMonth(false);
                }}
              >
                {monthShort.format(date)}
              </button>
            );
          })}
        </div>
      ) : (
        <DayPicker
          mode="single"
          required
          locale={de}
          month={month}
          onMonthChange={setMonth}
          startMonth={min ? toDate(min) : undefined}
          endMonth={max ? toDate(max) : undefined}
          selected={value ? toDate(value) : undefined}
          onSelect={(date) => onPick(toYmd(date))}
          disabled={[...(min ? [{ before: toDate(min) }] : []), ...(max ? [{ after: toDate(max) }] : [])]}
          autoFocus={autoFocus}
          hideNavigation
          showOutsideDays
          fixedWeeks
          classNames={{
            month_caption: "sr-only",
            month_grid: "dp-grid",
            weekday: "dp-wd",
            day: "dp-day",
            day_button: "dp-btn",
            selected: "is-sel",
            today: "is-today",
            outside: "is-out",
          }}
        />
      )}
      {(todayAllowed || (clearable && value)) && (
        <div className="dp-foot">
          {todayAllowed && (
            <button type="button" className="btn ghost" onClick={() => onPick(today)}>
              Heute
            </button>
          )}
          {clearable && value && (
            <button type="button" className="btn ghost ml-auto" onClick={() => onPick(null)}>
              Entfernen
            </button>
          )}
        </div>
      )}
    </>
  );
}
