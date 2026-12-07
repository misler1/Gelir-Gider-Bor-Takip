import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { todayKey } from "@/lib/ledger";
import { ScenarioContext } from "@/lib/scenario";

type MovementKind = "income" | "expense";
type WalletDate = { day: string; preferredDay: number };
type FilterSelections = Partial<Record<MovementKind, string>> & { wallet?: WalletDate };

const idleLimit = 60 * 60 * 1000;
const DateFiltersContext = createContext<{
  selections: Partial<Record<number, FilterSelections>>;
  updateSelection: (workspace: number, changes: FilterSelections) => void;
} | null>(null);

export function DateFilters({ children }: { children: ReactNode }) {
  // Keep selections across routes for the lifetime of this page.
  const [selections, setSelections] = useState<Partial<Record<number, FilterSelections>>>({});

  useEffect(() => {
    let lastActivity = Date.now();
    let timer: number;

    function scheduleReset() {
      window.clearTimeout(timer);
      const remaining = idleLimit - (Date.now() - lastActivity);
      if (remaining <= 0) {
        setSelections({});
      } else {
        timer = window.setTimeout(scheduleReset, remaining);
      }
    }

    function recordActivity() {
      const now = Date.now();
      if (now - lastActivity >= idleLimit) setSelections({});
      lastActivity = now;
      scheduleReset();
    }

    function restorePage(event: PageTransitionEvent) {
      if (event.persisted) setSelections({});
      recordActivity();
    }

    const activityEvents = ["pointerdown", "keydown", "wheel", "input", "click"];
    for (const name of activityEvents) {
      window.addEventListener(name, recordActivity, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", scheduleReset);
    window.addEventListener("focus", scheduleReset);
    window.addEventListener("pageshow", restorePage);
    scheduleReset();
    return () => {
      window.clearTimeout(timer);
      for (const name of activityEvents) {
        window.removeEventListener(name, recordActivity, true);
      }
      document.removeEventListener("visibilitychange", scheduleReset);
      window.removeEventListener("focus", scheduleReset);
      window.removeEventListener("pageshow", restorePage);
    };
  }, []);

  return (
    <DateFiltersContext.Provider value={{
      selections,
      updateSelection: (workspace, changes) => setSelections((previous) => ({
        ...previous, [workspace]: { ...previous[workspace], ...changes },
      })),
    }}>
      {children}
    </DateFiltersContext.Provider>
  );
}

export function useDateFilters() {
  const context = useContext(DateFiltersContext);
  const scenario = useContext(ScenarioContext);
  if (!context) throw new Error("DateFilters provider is missing");
  const workspace = scenario?.id ?? 0;
  const selection = context.selections[workspace];
  const today = todayKey();
  return {
    period: (kind: MovementKind) => selection?.[kind] ?? today.slice(0, 7),
    setPeriod: (kind: MovementKind, period: string) => context.updateSelection(workspace, { [kind]: period }),
    walletDate: selection?.wallet ?? { day: today, preferredDay: Number(today.slice(-2)) },
    setWalletDate: (wallet: WalletDate) => context.updateSelection(workspace, { wallet }),
  };
}
