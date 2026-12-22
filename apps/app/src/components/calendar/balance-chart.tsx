"use client";

import { useEffect, useRef, useState } from "react";
import { formatEur } from "@sums/core/format";
import { dayTone, lowestDay, type CalendarDay } from "@sums/core/engine/calendar";
import type { Ymd } from "@sums/core/engine/schedule";
import { compact, dayOf, longDate, monthOf, monthShort, shortDate, wholeEur } from "./labels";

type Day = CalendarDay & { balance: number };

const PAD = { right: 14, top: 16, bottom: 30 };

/** Balance over the visible window. Works as a slider: drag or use the arrow keys to pick a day. */
export function BalanceChart({ days, selected, onSelect, month }: { days: Day[]; selected: Ymd; onSelect: (date: Ymd) => void; month?: Ymd }) {
  const box = useRef<HTMLDivElement>(null);
  const [{ w, h }, setSize] = useState({ w: 800, h: 300 });
  useEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const narrow = w < 500;
  const left = narrow ? 38 : 56;
  const width = w - left - PAD.right;
  const high = Math.max(1000, ...days.map((d) => d.balance));
  const deep = Math.min(0, ...days.map((d) => d.balance));
  const unit = tickUnit(high - deep);
  const top = Math.ceil(high / unit) * unit;
  const bottom = Math.floor(deep / unit) * unit;
  const x = (i: number) => left + (i / (days.length - 1)) * width;
  const y = (v: number) => PAD.top + ((top - v) / (top - bottom)) * (h - PAD.top - PAD.bottom);
  // The balance holds during the day and changes at its end, so it is drawn as steps.
  const steps = (value: (d: Day) => number) =>
    days.map((d, i) => (i ? `H${x(i).toFixed(1)}V${y(value(d)).toFixed(1)}` : `M${x(0)},${y(value(d))}`)).join("");
  const ticks = Array.from({ length: Math.round((top - bottom) / unit) + 1 }, (_, i) => bottom + i * unit);

  const low = lowestDay(days)!;
  const lowAt = days.findIndex((d) => d.date === low.date);
  const found = days.findIndex((d) => d.date === selected);
  const at = Math.max(0, found);
  const current = days[at];
  const band = month ? days.flatMap((d, i) => (monthOf(d.date) === monthOf(month) ? [i] : [])) : [];
  const long = days.length > 45;
  const marks = days.flatMap((d, i) => ((long ? [1] : [1, 8, 15, 22]).includes(dayOf(d.date)) ? [{ d, i }] : []));

  const dateAt = (i: number) => days[Math.max(0, Math.min(days.length - 1, i))].date;
  const pick = (e: React.PointerEvent) => {
    const rect = box.current!.getBoundingClientRect();
    onSelect(dateAt(Math.round(((e.clientX - rect.left - left) / width) * (days.length - 1))));
  };

  return (
    <div
      className="cal-chart"
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="Tag auswählen"
      aria-valuemin={0}
      aria-valuemax={days.length - 1}
      aria-valuenow={at}
      aria-valuetext={`${longDate(current.date)}: ${formatEur(current.balance)}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
      }}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: 7, PageDown: -7 }[e.key];
        if (!step) return;
        e.preventDefault();
        onSelect(dateAt(at + step));
      }}
    >
      <svg width={w} height={h} aria-hidden>
        {band.length > 0 && (
          <rect className="cal-band" x={x(band[0])} width={Math.max(2, x(band.at(-1)!) - x(band[0]))} y={PAD.top - 6} height={h - PAD.bottom - PAD.top + 6} rx="4" />
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line className={t === 0 ? "cal-zero" : "cal-gridl"} x1={left} x2={w - PAD.right} y1={y(t)} y2={y(t)} />
            <text x={left - 8} y={y(t) + 4} textAnchor="end">
              {narrow ? compact(t) : wholeEur(t)}
            </text>
          </g>
        ))}
        {marks.map(({ d, i }) => (
          <text key={d.date} x={x(i)} y={h - 8} textAnchor="middle">
            {long ? monthShort(d.date) : shortDate(d.date)}
          </text>
        ))}
        <path className="cal-area" d={`${steps((d) => d.balance)}V${y(0)}H${left}Z`} />
        <path className="cal-reserve" d={`${steps((d) => Math.min(d.reserved, Math.max(0, d.balance)))}V${y(0)}H${left}Z`} />
        <path className="cal-curve" d={steps((d) => d.balance)} />
        {days.map((d, i) => {
          const trial = d.events.some((e) => e.kind === "trial");
          const bill = d.events.some((e) => e.interval && e.interval !== "monthly");
          return trial || bill ? <circle key={d.date} className={`cal-mark ${trial ? "trial" : ""}`} cx={x(i)} cy={y(0)} r="4" /> : null;
        })}
        {lowAt !== at && (
          <g>
            <circle className="cal-low-dot" cx={x(lowAt)} cy={y(low.balance)} r="4" />
            <text className="cal-low-text" x={Math.min(w - 60, Math.max(left + 30, x(lowAt)))} y={y(low.balance) - 11} textAnchor="middle">
              {wholeEur(low.balance)}
            </text>
          </g>
        )}
        {found >= 0 && (
          <>
            <line className="cal-cursor" x1={x(at)} x2={x(at)} y1={PAD.top - 6} y2={h - PAD.bottom} />
            <circle className={`cal-handle ${dayTone(current)}`} cx={x(at)} cy={y(current.balance)} r="7" />
          </>
        )}
      </svg>
    </div>
  );
}

/** Round step (1, 2 or 5 times a power of ten) that gives at most about five grid lines. */
function tickUnit(span: number): number {
  const raw = span / 5;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((u) => u >= raw)!;
}
