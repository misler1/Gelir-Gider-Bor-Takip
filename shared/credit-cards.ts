import { z } from "zod";
import { bankPaymentAmountPattern, decimal } from "./bank-debt";

export const creditCardLabel = "Kredi Kartı";
export const creditCardsPath = "/api/credit-cards";
export const latestCardPurchaseDay = "9998-12-31";
const money = z.string().trim().regex(bankPaymentAmountPattern).transform((value) => Math.round(decimal(value) * 100));
const positive = money.refine((value) => value > 0);
const rate = z.string().trim().regex(/^\d{1,3}(?:[.,]\d{1,4})?$/).refine((value) => decimal(value) <= 100).nullable();
const monthDay = z.number().int().min(1).max(31);
const day = z.string().regex(/^[1-9]\d{3}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
});

export const creditCardInput = z.object({
  name: z.string().trim().min(1).max(120),
  bank: z.string().trim().min(1).max(120),
  lastFour: z.string().trim().regex(/^\d{4}$/).nullable(),
  limit: positive.nullable(),
  closingDay: monthDay,
  dueDay: monthDay,
  interestRate: rate,
  lateRate: rate,
});
export const cardPurchaseInput = z.object({
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().max(60),
  cents: positive,
  day: day.refine((value) => value <= latestCardPurchaseDay),
});
export const cardPaymentInput = z.object({
  closesOn: day,
  cents: positive,
  day,
  requestId: z.string().regex(/^[A-Za-z0-9_-]{21}$/),
});

export interface CardTerms {
  closingDay: number;
  dueDay: number;
}

export interface CardActivity {
  id: number;
  kind: "purchase" | "payment";
  name: string;
  category: string;
  cents: number;
  day: string;
  closesOn: string;
  dueOn: string;
}

export interface CardStatement {
  closesOn: string;
  dueOn: string;
  total: number;
  paid: number;
  remaining: number;
  purchases: CardActivity[];
  payments: CardActivity[];
}

export interface CreditCardAccount extends CardTerms {
  id: number;
  name: string;
  bank: string;
  lastFour: string | null;
  limit: number | null;
  interestRate: string | null;
  lateRate: string | null;
  statements: CardStatement[];
}

function calendarDay(month: string, day: number, offset = 0) {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1 + offset;
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function billingDates(terms: CardTerms, purchaseDay: string, existing: { closesOn: string; dueOn: string }[] = []) {
  const month = purchaseDay.slice(0, 7);
  const closingOf = (period: string) => existing.find((row) => row.closesOn.startsWith(period));
  const currentClosing = closingOf(month)?.closesOn ?? calendarDay(month, terms.closingDay);
  const period = purchaseDay <= currentClosing ? month : calendarDay(month, 1, 1).slice(0, 7);
  const saved = closingOf(period);
  if (saved) return { closesOn: saved.closesOn, dueOn: saved.dueOn };

  const closesOn = calendarDay(period, terms.closingDay);
  const dueInSameMonth = calendarDay(period, terms.dueDay);
  return { closesOn, dueOn: dueInSameMonth > closesOn ? dueInSameMonth : calendarDay(period, terms.dueDay, 1) };
}

export function cardStatements(activity: CardActivity[]): CardStatement[] {
  const statements = new Map<string, CardStatement>();
  for (const row of activity) {
    const { closesOn, dueOn } = row;
    const statement = statements.get(closesOn) ?? { closesOn, dueOn, total: 0, paid: 0, remaining: 0, purchases: [], payments: [] };
    if (row.kind === "purchase") {
      statement.purchases.push(row);
      statement.total += row.cents;
    } else {
      statement.payments.push(row);
      statement.paid += row.cents;
    }
    statement.remaining = statement.total - statement.paid;
    statements.set(closesOn, statement);
  }
  return [...statements.values()].sort((a, b) => b.closesOn.localeCompare(a.closesOn));
}
