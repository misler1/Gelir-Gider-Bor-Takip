import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { creditCardsPath, type CreditCardAccount } from "@shared/credit-cards";
import { api } from "@shared/routes";
import { apiRequest } from "@/lib/queryClient";
import { useLedgerPath } from "@/lib/scenario";

export function useCreditCards() {
  const ledgerPath = useLedgerPath();
  return useQuery<CreditCardAccount[]>({ queryKey: [ledgerPath(creditCardsPath)] });
}

export function useSaveCardChange() {
  const ledgerPath = useLedgerPath();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ method, path = "", data }: { method: "POST" | "PUT" | "DELETE"; path?: string; data?: unknown }) => {
      const response = await apiRequest(method, ledgerPath(creditCardsPath + path), data);
      return response.status === 204 ? undefined : await response.json() as { id: number };
    },
    onSuccess: () => Promise.all([creditCardsPath, api.expenseEntries.list.path].map((path) =>
      queryClient.invalidateQueries({ queryKey: [ledgerPath(path)] }))),
  });
}
