import { Sidebar } from "./Sidebar";
import { ArrowLeft, Layers } from "lucide-react";
import { useContext } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ScenarioContext } from "@/lib/scenario";
import { AppBrand } from "@/components/AppBrand";
import { MobileNavigation } from "./MobileNavigation";

export function Layout({ children }: { children: React.ReactNode }) {
  const scenario = useContext(ScenarioContext);

  return (
    <div className="flex min-h-dvh bg-muted/30 max-md:[font-family:system-ui,sans-serif]">
      <Sidebar />
      
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="border-b border-border bg-card px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
          <AppBrand />
        </header>

        <div className="flex-1 overflow-y-auto p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:p-8">
          <div className="mx-auto max-w-7xl space-y-5 md:space-y-8">
            {scenario && (
              <section aria-label="Aktif senaryo" className="flex flex-col gap-4 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 to-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-card text-primary">
                    <Layers className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">Senaryo</p>
                    <p className="break-words text-lg font-semibold leading-tight" data-scenario-name>{scenario.name}</p>
                    <p className="mt-1 text-sm text-muted-foreground">Değişiklikler bu senaryoya kaydedilir.</p>
                  </div>
                </div>
                <Button asChild size="lg" className="h-12 w-full shrink-0 justify-center px-5 text-base font-semibold shadow-sm sm:w-auto">
                  <Link href="~/">
                    <ArrowLeft aria-hidden="true" />
                    Ana hesaba dön
                  </Link>
                </Button>
              </section>
            )}
            {children}
          </div>
        </div>
      </main>
      <MobileNavigation />
    </div>
  );
}
