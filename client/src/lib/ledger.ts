import { format, parseISO } from "date-fns";
import { tr } from "date-fns/locale/tr";
import { decimal, istanbulDay } from "../../../shared/bank-debt";

export function todayKey() {
  return istanbulDay();
}

// The API stores calendar dates as UTC timestamps.
export function dateKey(date: Date | string) {
  return new Date(date).toISOString().slice(0, 10);
}

export function periodLabel(period: string) {
  return format(parseISO(`${period}-01`), "MMMM yyyy", { locale: tr });
}

export function displayDate(day: string) {
  return format(parseISO(day), "dd.MM.yyyy");
}

export function toCents(amount: string) {
  const value = decimal(amount);
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

const currency = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });

export function formatMoney(cents: number) {
  return currency.format(cents / 100);
}

export interface Movement {
  id: number;
  kind: "income" | "expense";
  name: string;
  day: string;
  cents: number;
  settledDay: string | null;
  label?: string | null;
  detailPath?: string;
}

export function movementEditPath(kind: Movement["kind"], sourceId: number, entryId: number) {
  const page = kind === "income" ? "/income" : "/expenses";
  return `${page}/add?edit=${sourceId}&entry=${entryId}`;
}

function compareMovements(a: Movement, b: Movement) {
  return a.day.localeCompare(b.day) || Number(!!b.settledDay) - Number(!!a.settledDay)
    || b.kind.localeCompare(a.kind) || a.id - b.id;
}

export function summarizeMonth(movements: Movement[], period: string) {
  let incoming = 0;
  let outgoing = 0;
  for (const movement of movements) {
    if (movement.day.slice(0, 7) !== period) continue;
    if (movement.kind === "income") incoming += movement.cents;
    else outgoing += movement.cents;
  }
  return { incoming, outgoing, balance: incoming - outgoing };
}

export function summarizeWallet(movements: Movement[], through: string, expected = false) {
  const posted = movements.filter((movement) => movement.settledDay && movement.settledDay <= through);
  const opening = expected ? posted.reduce(
    (balance, movement) => balance + (movement.kind === "income" ? movement.cents : -movement.cents), 0,
  ) : 0;
  const included = expected
    ? movements.filter((movement) => !movement.settledDay && movement.day <= through)
    : posted.map((movement) => ({ ...movement, day: movement.settledDay! }));
  included.sort(compareMovements);

  let incoming = 0;
  let outgoing = 0;
  const rows = included.map((movement) => {
    if (movement.kind === "income") incoming += movement.cents;
    else outgoing += movement.cents;
    return { ...movement, balance: opening + incoming - outgoing };
  });

  return { incoming, outgoing, opening, balance: opening + incoming - outgoing, rows: rows.reverse() };
}

export function expectedMonthLedger(movements: Movement[], period: string) {
  let carry = 0;
  const inMonth: Movement[] = [];

  for (const movement of movements) {
    const day = movement.settledDay ?? movement.day;
    const month = day.slice(0, 7);
    if (month < period) {
      carry += movement.kind === "income" ? movement.cents : -movement.cents;
    } else if (month === period) {
      inMonth.push({ ...movement, day });
    }
  }

  let balance = carry;
  const rows: (Movement & { balance: number })[] = [];
  for (const movement of inMonth.sort(compareMovements)) {
    balance += movement.kind === "income" ? movement.cents : -movement.cents;
    if (!movement.settledDay) rows.push({ ...movement, balance });
  }
  return { carry, rows };
}
