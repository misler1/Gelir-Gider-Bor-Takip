import { z } from "zod";
import { bankPaymentAmountPattern, decimal, istanbulDay } from "./bank-debt";
import { amount, cents } from "./bank-plan";

const percentage = z.string().trim().regex(/^\d{1,3}(?:[.,]\d{1,4})?$/);
const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Geçerli bir tarih girin.");
const annualRule = z.object({ firstDay: calendarDay, rate: percentage });
const adjustmentRule = z.object({ rate: percentage, direction: z.enum(["add", "subtract"]) })
  .refine((rule) => rule.direction === "add" || decimal(rule.rate) <= 100, "Kesinti oranı yüzde 100'ü geçemez.");
const creditRule = z.object({
  principal: z.string().trim().regex(bankPaymentAmountPattern).refine((value) => cents(value) > 0),
  from: calendarDay,
  rate: percentage,
  tax: percentage,
});

export const incomeRulesSchema = z.object({
  annual: annualRule.optional(),
  adjustment: adjustmentRule.optional(),
  salary: z.boolean().optional(),
  advanceFor: z.number().int().positive().max(2147483647).optional(),
}).refine((rules) => !rules.advanceFor || (!rules.salary && !rules.annual && !rules.adjustment), "Avans için yalnızca bağlı maaşı seçin.");

export const expenseRulesSchema = z.object({
  annual: annualRule.optional(),
  adjustment: adjustmentRule.optional(),
  credit: creditRule.optional(),
});

export type IncomeRules = z.infer<typeof incomeRulesSchema>;
export type ExpenseRules = z.infer<typeof expenseRulesSchema>;

export const movementLabels = {
  income: ["Maaş", "Maaş Avansı", "Kira", "Prim", "Serbest Meslek", "Diğer Gelir"],
  expense: ["Kira", "Kredi", "Kredi Kartı", "Fatura", "Abonelik", "Sigorta", "Diğer Gider"],
};

export function annualAmount(base: string, day: string, rule?: IncomeRules["annual"]) {
  if (!rule || day < rule.firstDay) return base;
  const year = Number(day.slice(0, 4));
  const firstYear = Number(rule.firstDay.slice(0, 4));
  let anniversary = rule.firstDay.slice(5);
  if (anniversary === "02-29" && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) anniversary = "02-28";
  const times = year - firstYear + Number(day.slice(5) >= anniversary);
  const grown = Math.round(cents(base) * (1 + decimal(rule.rate) / 100) ** times);
  return Number.isSafeInteger(grown) ? amount(grown) : base;
}

export function plannedMovementAmount(base: string, day: string, rules?: IncomeRules | ExpenseRules | null) {
  const annual = annualAmount(base, day, rules?.annual);
  const adjustment = rules?.adjustment;
  if (!adjustment) return annual;
  const rate = decimal(adjustment.rate) / 100;
  const value = Math.round(cents(annual) * (1 + (adjustment.direction === "add" ? rate : -rate)));
  return Number.isSafeInteger(value) && value >= 0 ? amount(value) : annual;
}

export interface IncomeRuleRow {
  id: number;
  incomeId: number | null;
  date: Date;
  amount: string;
  settledAmount: string | null;
  advanceDeduction: string | null;
  settledAt: Date | null;
  isReceived: boolean | null;
  rules: IncomeRules | null;
}

export function incomeAmounts<T extends IncomeRuleRow>(rows: T[], includeExpectedAdvances = true) {
  const salaryRows = new Map<number, T[]>();
  const advances = new Map<number, { month: string; balance: number; received: boolean }[]>();
  for (const row of rows) {
    if (row.incomeId !== null && (row.rules?.salary || row.advanceDeduction)) {
      const items = salaryRows.get(row.incomeId) ?? [];
      items.push(row);
      salaryRows.set(row.incomeId, items);
    }
    if ((row.isReceived || includeExpectedAdvances) && row.rules?.advanceFor) {
      const receivedDay = row.isReceived && row.settledAt ? istanbulDay(row.settledAt) : row.date.toISOString().slice(0, 10);
      const [year, month] = receivedDay.split("-").map(Number);
      const eligible = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
      const items = advances.get(row.rules.advanceFor) ?? [];
      items.push({ month: eligible, balance: cents(row.settledAmount ?? row.amount), received: !!row.isReceived });
      advances.set(row.rules.advanceFor, items);
    }
  }
  const deductions = new Map<number, number>();
  for (const [id, salaries] of salaryRows) {
    const credits = advances.get(id)?.sort((a, b) => a.month.localeCompare(b.month));
    if (!credits) continue;
    const deduct = (row: T, limit: number, confirmedOnly = false) => {
      const month = row.date.toISOString().slice(0, 7);
      let total = 0;
      for (const credit of credits) {
        if (credit.month > month || total === limit) break;
        if (confirmedOnly && !credit.received) continue;
        const used = Math.min(credit.balance, limit - total);
        total += used;
        credit.balance -= used;
      }
      return total;
    };
    salaries.sort((a, b) => a.date.getTime() - b.date.getTime() || a.id - b.id);
    for (const row of salaries) {
      if (row.isReceived && row.advanceDeduction) deduct(row, cents(row.advanceDeduction), true);
    }
    for (const row of salaries) {
      if (!row.isReceived && row.rules?.salary) {
        const gross = plannedMovementAmount(row.amount, row.date.toISOString().slice(0, 10), row.rules);
        deductions.set(row.id, deduct(row, cents(gross)));
      }
    }
  }
  return rows.map((row) => {
    const gross = row.isReceived ? row.amount : plannedMovementAmount(row.amount, row.date.toISOString().slice(0, 10), row.rules);
    const deduction = deductions.get(row.id) ?? 0;
    return {
      ...row,
      plannedAmount: row.amount,
      amount: row.isReceived ? row.settledAmount ?? row.amount : deduction ? amount(cents(gross) - deduction) : gross,
      advanceDeduction: row.isReceived ? row.advanceDeduction : deduction ? amount(deduction) : null,
    };
  });
}

export interface ExpenseRuleRow {
  id: number;
  expenseId: number | null;
  date: Date;
  amount: string;
  settledAmount: string | null;
  settledAt: Date | null;
  isPaid: boolean | null;
  rules: ExpenseRules | null;
}

export function expenseAmounts<T extends ExpenseRuleRow>(rows: T[], today: string) {
  const balances = new Map<number, { principal: number; from: string; pending: boolean }>();
  return [...rows].sort((a, b) => a.date.getTime() - b.date.getTime() || a.id - b.id).map((row) => {
    const day = row.date.toISOString().slice(0, 10);
    const payable = row.isPaid ? row.settledAmount ?? row.amount : plannedMovementAmount(row.amount, day, row.rules);
    const credit = row.rules?.credit;
    let earlyAmount: string | null = null;
    if (credit && row.expenseId !== null) {
      const balance = balances.get(row.expenseId) ?? { principal: cents(credit.principal), from: credit.from, pending: false };
      const dailyRate = decimal(credit.rate) / 3000;
      const financeCost = (until: string) => {
        const days = Math.max(0, (Date.parse(until) - Date.parse(balance.from)) / 86_400_000);
        const interest = Math.round(balance.principal * dailyRate * days);
        return interest + Math.round(interest * decimal(credit.tax) / 100);
      };
      const dueCost = financeCost(day);
      const paidDay = row.settledAmount !== null && row.settledAt ? istanbulDay(row.settledAt) : day;
      const appliedCost = row.isPaid ? financeCost(paidDay) : dueCost;
      const principalPaid = Math.min(balance.principal, Math.max(0, cents(payable) - appliedCost));
      if (!balance.pending && !row.isPaid && today >= balance.from && today < day && principalPaid > 0) {
        const estimate = principalPaid + financeCost(today);
        if (estimate < cents(payable)) earlyAmount = amount(estimate);
      }
      if (!row.isPaid) balance.pending = true;
      balance.principal -= principalPaid;
      if (day > balance.from) balance.from = day;
      balances.set(row.expenseId, balance);
    }
    return { ...row, plannedAmount: row.amount, amount: payable, earlyAmount };
  });
}
