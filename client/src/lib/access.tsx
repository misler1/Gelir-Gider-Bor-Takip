import { fetchApp } from "@/lib/queryClient";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AccessStatus } from "@shared/access";

const statusKey = ["/api/auth/status"];
type AccessInput = { email?: string; password?: string; pin?: string; currentPassword?: string; token?: string };

async function accessRequest(path: string, data?: AccessInput): Promise<AccessStatus> {
  const response = await fetchApp(`/api/auth/${path}`, data === undefined ? undefined : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.message ?? "Bağlantı kurulamadı. Tekrar deneyin.");
  return result;
}

const AccessContext = createContext<{
  status: AccessStatus | undefined;
  loading: boolean;
  failed: boolean;
  refresh: () => void;
  submit: (path: string, data?: AccessInput) => Promise<void>;
} | null>(null);

export function AccessProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const changes = useRef<BroadcastChannel | null>(null);
  const query = useQuery({
    queryKey: statusKey,
    queryFn: async () => {
      const current = await accessRequest("status");
      if (client.getQueryData<AccessStatus>(statusKey)?.email !== current.email) {
        client.removeQueries({ predicate: (item) => item.queryKey[0] !== statusKey[0] });
      }
      return current;
    },
    refetchOnWindowFocus: "always", refetchInterval: 30_000,
  });
  const status = query.data;

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("uz-finans-access");
    changes.current = channel;
    channel.onmessage = () => {
      client.removeQueries({ predicate: (item) => item.queryKey[0] !== statusKey[0] });
      void client.resetQueries({ queryKey: statusKey });
    };
    return () => { changes.current = null; channel.close(); };
  }, [client]);

  useEffect(() => {
    if (!status) return;
    if (!status.sessionUntil) {
      client.removeQueries({ predicate: (item) => item.queryKey[0] !== statusKey[0] });
      return;
    }
    if (!status.scenariosUntil) {
      client.removeQueries({ predicate: (item) => String(item.queryKey[0]).startsWith("/api/scenarios") });
    }
    const remaining = (status.scenariosUntil ?? status.sessionUntil) - Date.now();
    const timer = window.setTimeout(() => {
      client.setQueryData<AccessStatus>(statusKey, (previous) => {
        if (!previous) return previous;
        const now = Date.now();
        return {
          ...previous,
          email: previous.sessionUntil && previous.sessionUntil > now ? previous.email : null,
          sessionUntil: previous.sessionUntil && previous.sessionUntil > now ? previous.sessionUntil : null,
          scenariosUntil: previous.scenariosUntil && previous.scenariosUntil > now ? previous.scenariosUntil : null,
        };
      });
    }, Math.max(0, remaining) + 25);
    return () => window.clearTimeout(timer);
  }, [client, status]);

  return (
    <AccessContext.Provider value={{
      status, loading: query.isPending, failed: query.isError,
      refresh: () => { void query.refetch(); },
      submit: async (path, data = {}) => {
        const updated = await accessRequest(path, data);
        await client.cancelQueries({ queryKey: statusKey });
        if (client.getQueryData<AccessStatus>(statusKey)?.email !== updated.email) {
          client.removeQueries({ predicate: (item) => item.queryKey[0] !== statusKey[0] });
        }
        client.setQueryData(statusKey, updated);
        changes.current?.postMessage("access-changed");
      },
    }}>
      {children}
    </AccessContext.Provider>
  );
}

export function useAccess() {
  const access = useContext(AccessContext);
  if (!access) throw new Error("AccessProvider is missing");
  return access;
}
