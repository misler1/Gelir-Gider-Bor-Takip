import { useMemo } from "react";
import { RecurringMovementForm, type SavedMovementPlan } from "@/components/RecurringMovementForm";
import { useCreateExpense, useExpenseEntries, useExpenses, useUpdateExpense } from "@/hooks/use-expenses";
import { dateKey } from "@/lib/ledger";

export default function AddExpense() {
  const editId = new URLSearchParams(window.location.search).get("edit");
  const { data: expenses = [] } = useExpenses();
  const { data: entries } = useExpenseEntries();
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const expense = expenses?.find((item) => item.id === Number(editId));
  const source = useMemo<SavedMovementPlan | undefined>(() => {
    if (!expense || !entries) return;
    const saved = entries.filter((item) => item.expenseId === expense.id);
    return {
      ...expense,
      schedule: saved.length ? saved.map((item) => ({
        entryId: item.id, date: dateKey(item.date), amount: item.plannedAmount ?? item.amount, settled: !!item.isPaid,
      })) : expense.monthlySchedule.map((item) => ({
        date: dateKey(item.date), amount: item.amount, settled: item.paid,
      })),
    };
  }, [expense, entries]);

  return (
    <RecurringMovementForm
      kind="expense"
      editId={editId}
      source={source}
      labels={expenses.flatMap((item) => item.label ? [item.label] : [])}
      isPending={create.isPending || update.isPending}
      onSave={({ monthlySchedule, ...draft }) => {
        const payload = { ...draft, monthlySchedule: monthlySchedule.map((item) => ({ ...item, paid: false })) };
        return editId ? update.mutateAsync({ id: Number(editId), ...payload }) : create.mutateAsync(payload);
      }}
    />
  );
}
