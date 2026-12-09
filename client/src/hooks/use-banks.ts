import { fetchApp } from "@/lib/queryClient";
import { useLedgerPath } from "@/lib/scenario";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl, type BankPaymentRequest } from "../shared/routes";
import type { CreateBankRequest } from "../shared/schema";

function useRefreshBankData() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: [ledgerPath(api.banks.list.path)] }),
    queryClient.invalidateQueries({ queryKey: [ledgerPath(api.expenseEntries.list.path)] }),
    queryClient.invalidateQueries({ queryKey: [ledgerPath(api.expenses.list.path)] }),
  ]);
}

// === BANKS ===
export function useBanks() {
  const ledgerPath = useLedgerPath();
  return useQuery({
    queryKey: [ledgerPath(api.banks.list.path)],
    queryFn: async () => {
      const res = await fetchApp(ledgerPath(api.banks.list.path));
      if (!res.ok) throw new Error("Bankalar yüklenemedi.");
      return api.banks.list.responses[200].parse(await res.json());
    },
  });
}

export function useCreateBank() {
  const ledgerPath = useLedgerPath();
  const refresh = useRefreshBankData();

  return useMutation({
    mutationFn: async (data: CreateBankRequest) => {
      const res = await fetchApp(ledgerPath(api.banks.create.path), {
        method: api.banks.create.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Banka eklenemedi.");
      return api.banks.create.responses[201].parse(await res.json());
    },
    onSuccess: refresh,
  });
}

export function useUpdateBank() {
  const ledgerPath = useLedgerPath();
  const refresh = useRefreshBankData();

  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: { id: number } & Partial<CreateBankRequest>) => {
      const url = buildUrl(ledgerPath(api.banks.update.path), { id });
      const res = await fetchApp(url, {
        method: api.banks.update.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error("Banka güncellenemedi.");
      return api.banks.update.responses[200].parse(await res.json());
    },
    onSuccess: refresh,
  });
}

export function useDeleteBank() {
  const ledgerPath = useLedgerPath();
  const refresh = useRefreshBankData();

  return useMutation({
    mutationFn: async (id: number) => {
      const url = buildUrl(ledgerPath(api.banks.delete.path), { id });
      const res = await fetchApp(url, {
        method: api.banks.delete.method,
      });
      if (!res.ok) throw new Error("Banka silinemedi.");
    },
    onSuccess: refresh,
  });
}

export function useBankPlan(bankId: number) {
  const ledgerPath = useLedgerPath();
  return useQuery({
    queryKey: [ledgerPath(api.banks.list.path), bankId, "plan"],
    enabled: Number.isSafeInteger(bankId) && bankId > 0,
    queryFn: async () => {
      const response = await fetchApp(buildUrl(ledgerPath(api.banks.plan.path), { id: bankId }));
      if (!response.ok) throw new Error("Ödeme planı yüklenemedi.");
      return api.banks.plan.responses[200].parse(await response.json());
    },
  });
}

export function usePayBank() {
  const ledgerPath = useLedgerPath();
  const refresh = useRefreshBankData();
  return useMutation({
    mutationFn: async ({ id, ...input }: BankPaymentRequest & { id: number }) => {
      const response = await fetchApp(buildUrl(ledgerPath(api.banks.pay.path), { id }), {
        method: api.banks.pay.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Ödeme kaydedilemedi.");
      return api.banks.pay.responses[201].parse(result);
    },
    onSuccess: refresh,
    onError: refresh,
  });
}
