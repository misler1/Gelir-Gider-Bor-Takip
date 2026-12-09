import { fetchApp } from "@/lib/queryClient";
import { useLedgerPath } from "@/lib/scenario";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "../shared/routes";
import type {
  CreateIncomeRequest,
  UpdateIncomeEntryRequest,
} from "../shared/schema";

// === INCOMES (Master Definitions) ===
export function useIncomes() {
  const ledgerPath = useLedgerPath();
  return useQuery({
    queryKey: [ledgerPath(api.incomes.list.path)],
    queryFn: async ({ signal }) => {
      const res = await fetchApp(ledgerPath(api.incomes.list.path), { signal });
      if (!res.ok) throw new Error("Gelirler yüklenemedi.");
      return api.incomes.list.responses[200].parse(await res.json());
    },
  });
}

export function useCreateIncome() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateIncomeRequest) => {
      const res = await fetchApp(ledgerPath(api.incomes.create.path), {
        method: api.incomes.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Gelir kaydedilemedi.");
      }
      return api.incomes.create.responses[201].parse(await res.json());
    },
    onSuccess: async () => {
      const queries = [api.incomes.list.path, api.incomeEntries.list.path]
        .map((path) => ({ queryKey: [ledgerPath(path)] }));
      await Promise.all(queries.map((query) => queryClient.cancelQueries(query)));
      await Promise.all(queries.map((query) => queryClient.invalidateQueries(query)));
    },
  });
}

export function useDeleteIncome() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(ledgerPath(api.incomes.delete.path), { id });
      const res = await fetchApp(url, { method: api.incomes.delete.method });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Gelir silinemedi.");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.incomes.list.path)] });
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.incomeEntries.list.path)] });
    },
  });
}

export function useUpdateIncome() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: { id: number } & CreateIncomeRequest) => {
      const url = buildUrl(ledgerPath(api.incomes.update.path), { id });
      const res = await fetchApp(url, {
        method: api.incomes.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Gelir güncellenemedi.");
      }
      return api.incomes.update.responses[200].parse(await res.json());
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.incomes.list.path)] }),
      queryClient.invalidateQueries({ queryKey: [ledgerPath(api.incomeEntries.list.path)] }),
    ]),
  });
}

// === INCOME ENTRIES (Monthly instances) ===
export function useIncomeEntries(params?: {
  month?: string;
  startDate?: string;
  endDate?: string;
}) {
  const ledgerPath = useLedgerPath();
  const queryKey = [
    ledgerPath(api.incomeEntries.list.path),
    params?.month,
    params?.startDate,
    params?.endDate,
  ].filter(Boolean);

  return useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      let url = ledgerPath(api.incomeEntries.list.path);

      if (params) {
        const queryParams = new URLSearchParams();
        if (params.month) queryParams.set("month", params.month);
        if (params.startDate) queryParams.set("startDate", params.startDate);
        if (params.endDate) queryParams.set("endDate", params.endDate);
        url += `?${queryParams.toString()}`;
      }

      const res = await fetchApp(url, { signal });
      if (!res.ok) throw new Error("Gelir hareketleri yüklenemedi.");
      return api.incomeEntries.list.responses[200].parse(await res.json());
    },
  });
}

export function useUpdateIncomeEntry() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      { id, ...updates }: { id: number } & UpdateIncomeEntryRequest
    ) => {
      const url = buildUrl(ledgerPath(api.incomeEntries.update.path), { id });
      const res = await fetchApp(url, {
        method: api.incomeEntries.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.message || "Tahsilat durumu güncellenemedi.");
      }
      return api.incomeEntries.update.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [ledgerPath(api.incomeEntries.list.path)],
      });
    },
  });
}
