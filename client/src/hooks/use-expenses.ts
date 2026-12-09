import { fetchApp } from "@/lib/queryClient";
import { useLedgerPath } from "@/lib/scenario";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "../shared/routes";
import type {
  CreateExpenseRequest,
  UpdateExpenseEntryRequest,
} from "../shared/schema";

// === EXPENSES (Master Definitions) ===
export function useExpenses() {
  const ledgerPath = useLedgerPath();
  return useQuery({
    queryKey: [ledgerPath(api.expenses.list.path)],
    queryFn: async ({ signal }) => {
      const res = await fetchApp(ledgerPath(api.expenses.list.path), { signal });
      if (!res.ok) throw new Error("Giderler yüklenemedi.");
      return api.expenses.list.responses[200].parse(await res.json());
    },
  });
}

export function useCreateExpense() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateExpenseRequest) => {
      const res = await fetchApp(ledgerPath(api.expenses.create.path), {
        method: api.expenses.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Gider kaydedilemedi.");
      }
      return api.expenses.create.responses[201].parse(await res.json());
    },
    onSuccess: async () => {
      const queries = [api.expenses.list.path, api.expenseEntries.list.path]
        .map((path) => ({ queryKey: [ledgerPath(path)] }));
      await Promise.all(queries.map((query) => queryClient.cancelQueries(query)));
      await Promise.all(queries.map((query) => queryClient.invalidateQueries(query)));
    },
  });
}

export function useDeleteExpense() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(ledgerPath(api.expenses.delete.path), { id });
      const res = await fetchApp(url, { method: api.expenses.delete.method });
      if (!res.ok) throw new Error("Gider silinemedi.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.expenses.list.path)] });
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.expenseEntries.list.path)] });
    },
  });
}

export function useUpdateExpense() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: { id: number } & CreateExpenseRequest) => {
      const url = buildUrl(ledgerPath(api.expenses.update.path), { id });
      const res = await fetchApp(url, {
        method: api.expenses.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Gider güncellenemedi.");
      }
      return api.expenses.update.responses[200].parse(await res.json());
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.expenses.list.path)] }),
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.expenseEntries.list.path)] }),
    ]),
  });
}

// === EXPENSE ENTRIES (Monthly instances) ===
export function useExpenseEntries(params?: {
  month?: string;
  startDate?: string;
  endDate?: string;
}) {
  const ledgerPath = useLedgerPath();
  const queryKey = [
    ledgerPath(api.expenseEntries.list.path),
    params?.month,
    params?.startDate,
    params?.endDate,
  ].filter(Boolean);

  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      let url = ledgerPath(api.expenseEntries.list.path);

      if (params) {
        const queryParams = new URLSearchParams();
        if (params.month) queryParams.set("month", params.month);
        if (params.startDate) queryParams.set("startDate", params.startDate);
        if (params.endDate) queryParams.set("endDate", params.endDate);
        url += `?${queryParams.toString()}`;
      }

      const res = await fetchApp(url, { signal });
      if (!res.ok) throw new Error("Gider hareketleri yüklenemedi.");
      return api.expenseEntries.list.responses[200].parse(await res.json());
    },
  });
}

export function useUpdateExpenseEntry() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      { id, ...updates }: { id: number } & UpdateExpenseEntryRequest
    ) => {
      const url = buildUrl(ledgerPath(api.expenseEntries.update.path), { id });
      const res = await fetchApp(url, {
        method: api.expenseEntries.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Ödeme durumu güncellenemedi.");
      }
      return api.expenseEntries.update.responses[200].parse(await res.json());
    },
    onSuccess: () => queryClient.invalidateQueries({
      queryKey: [ledgerPath(api.expenseEntries.list.path)],
    }),
  });
}
