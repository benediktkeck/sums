# Changelog

## 1.2.0

- New calendar layout: days with payments are tiles, empty days step back. The first and last row reach into the neighbouring months, and in the last week of a month the following week is shown too. The month fits on one screen on most desktops. Days with many payments are grouped by category and can be expanded to see every one. A label marks where the next month starts, and large screens use more of their width.
- Phones open the calendar as a list.
- The account balance is now a card at the side: today's balance (click to change it, empty it to remove it), what still comes in and goes out, the end of the month and the lowest day.
- Calendar: income without a date no longer reduces or reverses the weekly booking for everyday costs. It is left out of the balance until it has a date, and the calendar shows how much is missing.

## 1.1.1

- Date fields have their own date picker instead of the browser's: type a date (`1.3.` is enough) or pick it from a calendar; on phones and tablets it opens as a sheet.

## 1.1.0

- New calendar page: how much money should be in the account on any day, up to a year ahead. A month view (or the same month as a list) with the balance of every day, and a small curve for the coming months. Drag a payment to another day, try out a one-off booking, or flip a scenario and see the lowest point move. Part of the balance is marked as reserved for coming quarterly and yearly bills.
- Income and savings can get a payment date too. Whatever has no date, like groceries, is taken off once a week.
- Fixed costs can get a due date and a contract term (term end, notice period, what happens afterwards). The list has a column for the next payment that sorts by date, marks contracts that have to be cancelled soon, and the overview lists what is due or has to be cancelled in the next 30 days.

## 1.0.1

- Website: the app's old paths (`/uebersicht`, `/einstellungen/…`, `/datenschutz`, …) redirect to the app's address (`SUMS_APP_URL`).
- Dependency updates, including Next.js 16.4.6.

## 1.0.0

First public release.

- Plan income, fixed costs (monthly to yearly), variable costs and savings; see what is left each month and how it is split between people.
- Scenarios that change amounts or switch items on and off, with their impact.
- Savings accounts and depots with a growth projection.
- Undo/redo, automatic version history and named save states.
- Optional commute module: fuel costs from office days, distance and consumption.
- Two storage modes: in the browser (local) or SQLite on your server; backup files move plans between them.
- Docker image for self-hosting (`linux/amd64`, `linux/arm64`), optional shared password with rate-limited login.
- Optional cookieless analytics (off by default) with a per-browser opt-out.
