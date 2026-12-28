import { formatDate } from "@sums/core/format";
import { nextDates, type Payment } from "@sums/core/engine/calendar";
import type { Ymd } from "@sums/core/engine/schedule";
import { INTERVAL_LABEL } from "@sums/core/model/ops";

/** German date and amount labels of the calendar. */

const label = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("de-DE", { timeZone: "UTC", ...options });
  return (date: Ymd) => format.format(new Date(`${date}T00:00:00Z`));
};
/** "Freitag, 1. Januar" */
export const longDate = label({ weekday: "long", day: "numeric", month: "long" });
/** "1. Jan." */
export const shortDate = label({ day: "numeric", month: "short" });
/** "1. Januar" */
export const dayMonth = label({ day: "numeric", month: "long" });
/** "Fr" */
export const weekdayShort = label({ weekday: "short" });
/** "Januar" */
export const monthName = label({ month: "long" });
export const monthShort = label({ month: "short" });
/** "Januar 2027" */
export const monthYear = label({ month: "long", year: "numeric" });

export const yearOf = (date: Ymd) => date.slice(0, 4);
export const monthOf = (date: Ymd) => date.slice(0, 7);
export const dayOf = (date: Ymd) => Number(date.slice(8));
export const monthStart = (date: Ymd): Ymd => `${monthOf(date)}-01`;

const wholeFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const thousands = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const minus = (s: string) => s.replace("-", "−");
const round = (n: number) => Math.round(n) || 0;

/** `1.235` */
export const whole = (n: number) => minus(wholeFormat.format(round(n)));
/** `1.235 €` */
export const wholeEur = (n: number) => `${whole(n)} €`;
/** `+1.235` / `−1.235` */
export const wholeSigned = (n: number) => `${n > 0 ? "+" : ""}${minus(wholeFormat.format(round(n)))}`;
/** `+1.235 €` / `−1.235 €` */
export const wholeSignedEur = (n: number) => `${wholeSigned(n)} €`;
/** Text colour of a signed amount. */
export const amountTone = (n: number) => (n > 0.005 ? "text-pos" : n < -0.005 ? "text-neg" : "");
/** `4k`, for narrow axes */
export const compact = (n: number) => (Math.abs(n) >= 1000 ? `${minus(thousands.format(n / 1000))}k` : minus(wholeFormat.format(round(n))));

/** "jeden 15.", "am Monatsende", "jährlich, nächste am 01.04.2027" */
export function rhythm(payment: Pick<Payment, "dueDate" | "interval">, today: Ymd): string {
  if (!payment.dueDate) return "ohne Termin";
  if (payment.interval === "monthly") {
    const day = dayOf(payment.dueDate);
    return day === 31 ? "am Monatsende" : `jeden ${day}.`;
  }
  return `${INTERVAL_LABEL[payment.interval].toLowerCase()}, nächste am ${formatDate(nextDates(payment, today, 1)[0])}`;
}
