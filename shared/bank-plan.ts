import type { Bank } from "./schema";
import {
  applyPaymentChanges, BANK_INTEREST_TAX, decimal, paymentOverride,
  type BankPaymentChanges, type BankProjection,
} from "./bank-debt";

export type BankPlanInput = Pick<Bank,
  "totalDebt" | "interestRate" | "interestType" | "minPaymentAmount" | "minPaymentType"
  | "paymentDueDay" | "isActive" | "balanceDay" | "nextPaymentDay" | "unpaidCharges"
  | "paidMonths" | "customPayments"
> & Partial<Pick<Bank, "paidExternally" | "externalPayoffDay">>;

const MAX_MONTHS = 360;
const DAY_MS = 86_400_000;

export function validBankPaymentTerms(bank: Pick<Bank, "minPaymentAmount"> & Partial<Pick<Bank, "paidExternally" | "externalPayoffDay">>) {
  return bank.paidExternally === true || (!bank.externalPayoffDay && decimal(bank.minPaymentAmount) > 0);
}

export function cents(value: string) {
  const amount = decimal(value);
  return Number.isFinite(amount) ? Math.max(0, Math.round(amount * 100)) : 0;
}

export function amount(cents: number) {
  return (cents / 100).toFixed(2);
}

export function dueDay(month: string, day: number, offset = 0) {
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, monthNumber + offset, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthNumber - 1 + offset, Math.min(day, last))).toISOString().slice(0, 10);
}

export function nextDue(day: string, due: number) {
  const month = day.slice(0, 7);
  const candidate = dueDay(month, due);
  return candidate >= day ? candidate : dueDay(month, due, 1);
}

export function interestCharges(bank: Pick<BankPlanInput, "interestRate" | "interestType">, principal: number, from: string, to: string) {
  const days = Math.max(0, (Date.parse(to) - Date.parse(from)) / DAY_MS);
  const rate = decimal(bank.interestRate) / (bank.interestType === "Daily" ? 100 : 3000);
  const interest = Math.round(principal * (Number.isFinite(rate) ? Math.max(0, rate) : 0) * days);
  return {
    interest,
    bsmv: Math.round(interest * BANK_INTEREST_TAX),
    kkdf: Math.round(interest * BANK_INTEREST_TAX),
  };
}

export function updatePlanTerms(
  bank: BankPlanInput,
  updates: Partial<Omit<BankPlanInput, "customPayments">> & { customPayments?: BankPaymentChanges },
  today: string,
) {
  const balanceDay = bank.balanceDay ?? today;
  const due = bank.paymentDueDay ?? 5;
  const firstDay = bank.nextPaymentDay ?? nextDue(balanceDay, due);
  const reopened = cents(bank.totalDebt) + cents(bank.unpaidCharges) === 0
    && updates.totalDebt !== undefined && cents(updates.totalDebt) > 0;
  const changesInterest = (updates.totalDebt !== undefined && cents(updates.totalDebt) !== cents(bank.totalDebt))
    || (updates.interestRate !== undefined && decimal(updates.interestRate) !== decimal(bank.interestRate))
    || (updates.interestType !== undefined && updates.interestType !== bank.interestType);
  const costs = changesInterest ? interestCharges(bank, cents(bank.totalDebt), balanceDay, today) : null;
  return {
    balanceDay: changesInterest ? today : balanceDay,
    nextPaymentDay: reopened
      ? nextDue(today, updates.paymentDueDay ?? due)
      : dueDay(firstDay.slice(0, 7), updates.paymentDueDay ?? due),
    unpaidCharges: costs ? amount(cents(bank.unpaidCharges) + costs.interest + costs.bsmv + costs.kkdf) : bank.unpaidCharges,
    paidMonths: reopened ? [] : bank.paidMonths,
    customPayments: applyPaymentChanges(reopened ? {} : bank.customPayments, updates.customPayments ?? {}),
  };
}

export function projectBank(bank: BankPlanInput, today: string): BankProjection {
  let principal = cents(bank.totalDebt);
  let charges = cents(bank.unpaidCharges);
  let from = bank.balanceDay ?? today;
  const accrued = interestCharges(bank, principal, from, today);
  const currentDebt = principal + charges + accrued.interest + accrued.bsmv + accrued.kkdf;
  if (bank.paidExternally) {
    if (!bank.externalPayoffDay || !bank.isActive || currentDebt === 0) {
      return { rows: [], currentDebt, closingDay: null, hasRemainder: false };
    }
    const day = [bank.externalPayoffDay, today, from].sort().at(-1)!;
    const costs = interestCharges(bank, principal, from, day);
    const startingDebt = principal + charges;
    const payment = startingDebt + costs.interest + costs.bsmv + costs.kkdf;
    return {
      rows: [{ day, month: day.slice(0, 7), startingDebt, ...costs, payment, remainingDebt: 0 }],
      currentDebt, closingDay: day, hasRemainder: false,
    };
  }
  const due = bank.paymentDueDay ?? 5;
  const firstDay = bank.nextPaymentDay ?? nextDue(from, due);
  const rows: BankProjection["rows"] = [];
  let closingDay: string | null = null;
  const steps = Object.entries(bank.customPayments)
    .map(([month, value]) => ({ month, ...paymentOverride(value) }))
    .filter((override) => override.scope === "following")
    .sort((a, b) => a.month.localeCompare(b.month));
  let stepIndex = 0;
  let continuingAmount: string | undefined;

  for (let offset = 0; bank.isActive && principal + charges > 0 && offset < MAX_MONTHS; offset++) {
    const day = dueDay(firstDay.slice(0, 7), due, offset);
    const month = day.slice(0, 7);
    if (bank.paidMonths.includes(month)) continue;
    const startingDebt = principal + charges;
    const costs = interestCharges(bank, principal, from, day);
    charges += costs.interest + costs.bsmv + costs.kkdf;
    while (stepIndex < steps.length && steps[stepIndex].month <= month) {
      continuingAmount = steps[stepIndex++].amount;
    }
    const exact = bank.customPayments[month];
    const custom = exact === undefined ? continuingAmount : paymentOverride(exact).amount;
    const budget = custom !== undefined ? cents(custom) : bank.minPaymentType === "percentage"
      ? Math.max(0, Math.round((principal + charges) * (decimal(bank.minPaymentAmount) || 0) / 100))
      : cents(bank.minPaymentAmount);
    const payment = Math.min(budget, principal + charges);
    principal -= Math.max(0, payment - charges);
    charges = Math.max(0, charges - payment);
    const remainingDebt = principal + charges;
    rows.push({ day, month, startingDebt, ...costs, payment, remainingDebt });
    if (remainingDebt === 0) closingDay = day;
    from = from > day ? from : day;
  }

  return { rows, currentDebt, closingDay, hasRemainder: !!bank.isActive && principal + charges > 0 };
}
