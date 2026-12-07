import { createContext, useContext } from "react";
import type { scenarios } from "../../../shared/schema";

export type Scenario = typeof scenarios.$inferSelect;
export const scenariosPath = "/api/scenarios";
export const ScenarioContext = createContext<Scenario | null>(null);

export async function readScenarioResponse<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 409) throw new Error("Bu adda bir senaryo zaten var.");
  if (response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("Senaryo servisine ulaşılamadı. Uygulama sunucusunu yeniden başlatıp tekrar deneyin.");
  }
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(fallback);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(fallback);
  }
}

export function useLedgerPath() {
  const scenario = useContext(ScenarioContext);
  return (path: string) => scenario ? `${scenariosPath}/${scenario.id}${path.slice("/api".length)}` : path;
}
