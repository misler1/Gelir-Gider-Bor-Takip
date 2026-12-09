import { useMemo } from "react";
import { useIncomeEntries } from "@/hooks/use-incomes";
import { useExpenseEntries } from "@/hooks/use-expenses";
import { dateKey, movementEditPath, toCents, type Movement } from "@/lib/ledger";
import { istanbulDay } from "../../../shared/bank-debt";

function settlementDay(settledAt: string | Date | null, scheduledDate: string | Date, today: string) {
  if (settledAt) return istanbulDay(new Date(settledAt));
  const scheduledDay = dateKey(scheduledDate);
  return scheduledDay < today ? scheduledDay : today;
}

export function useWallet() {
  const incomes = useIncomeEntries();
  const expenses = useExpenseEntries();

  const today = istanbulDay();
  const movements = useMemo<Movement[]>(() => [
    ...(incomes.data ?? []).map((entry): Movement => ({
      id: entry.id,
      kind: "income",
      name: entry.incomeName,
      label: entry.label,
      day: dateKey(entry.date),
      cents: toCents(entry.amount),
      settledDay: entry.isReceived ? settlementDay(entry.settledAt, entry.date, today) : null,
      detailPath: entry.incomeId === null ? undefined : movementEditPath("income", entry.incomeId, entry.id),
    })),
    ...(expenses.data ?? []).map((entry): Movement => ({
      id: entry.id,
      kind: "expense",
      name: entry.expenseName,
      label: entry.label,
      day: dateKey(entry.date),
      cents: toCents(entry.amount),
      settledDay: entry.isPaid ? settlementDay(entry.settledAt, entry.date, today) : null,
      detailPath: entry.cardId ? `/credit-cards/${entry.cardId}?statement=${entry.cardClosesOn}` : entry.bankId
        ? entry.bankMonth ? `/banks/${entry.bankId}/plan` : undefined
        : entry.expenseId === null ? undefined : movementEditPath("expense", entry.expenseId, entry.id),
    })),
  ], [incomes.data, expenses.data, today]);

  return {
    incomes,
    expenses,
    movements,
    isLoading: incomes.isLoading || expenses.isLoading,
    isError: incomes.isError || expenses.isError,
  };
}
