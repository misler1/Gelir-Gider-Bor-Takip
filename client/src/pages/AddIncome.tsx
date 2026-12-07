import { useMemo } from "react";
import { RecurringMovementForm, type SavedMovementPlan } from "@/components/RecurringMovementForm";
import { useCreateIncome, useIncomeEntries, useIncomes, useUpdateIncome } from "@/hooks/use-incomes";
import { dateKey } from "@/lib/ledger";

export default function AddIncome() {
  const editId = new URLSearchParams(window.location.search).get("edit");
  const { data: incomes = [] } = useIncomes();
  const { data: entries } = useIncomeEntries();
  const create = useCreateIncome();
  const update = useUpdateIncome();
  const income = incomes?.find((item) => item.id === Number(editId));
  const source = useMemo<SavedMovementPlan | undefined>(() => {
    if (!income || !entries) return;
    const saved = entries.filter((item) => item.incomeId === income.id);
    return {
      ...income, amount: income.baseAmount, date: income.baseDate,
      schedule: saved.length ? saved.map((item) => ({
        entryId: item.id, date: dateKey(item.date), amount: item.plannedAmount ?? item.amount, settled: !!item.isReceived,
      })) : income.monthlySchedule.map((item) => ({
        date: dateKey(item.date), amount: item.amount, settled: item.approved,
      })),
    };
  }, [income, entries]);

  return (
    <RecurringMovementForm
      kind="income"
      editId={editId}
      source={source}
      labels={incomes.flatMap((item) => item.label ? [item.label] : [])}
      salaries={incomes.filter((item) => item.id !== Number(editId) && item.rules?.salary).map(({ id, name }) => ({ id, name }))}
      isPending={create.isPending || update.isPending}
      onSave={({ amount, date, monthlySchedule, ...draft }) => {
        const payload = {
          ...draft,
          baseAmount: amount,
          baseDate: date,
          monthlySchedule: monthlySchedule.map((item) => ({ ...item, approved: false })),
        };
        return editId ? update.mutateAsync({ id: Number(editId), ...payload }) : create.mutateAsync(payload);
      }}
    />
  );
}
