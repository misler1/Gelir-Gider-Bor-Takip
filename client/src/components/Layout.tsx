import { Sidebar } from "./Sidebar";
import { ArrowLeft, Layers, Menu } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useContext, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ScenarioContext } from "@/lib/scenario";
import { AppBrand } from "@/components/AppBrand";

export function Layout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const scenario = useContext(ScenarioContext);

  return (
    <div className="flex min-h-screen bg-muted/30">
      <Sidebar />
      
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <div className="md:hidden flex items-center justify-between p-4 bg-card border-b border-border">
          <AppBrand />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button aria-label="Menüyü aç" className="p-2 -mr-2 text-muted-foreground hover:text-foreground">
                <Menu className="w-6 h-6" />
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-72">
              <SheetTitle className="sr-only">Gezinme</SheetTitle>
              <Sidebar mobile onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500 slide-in-from-bottom-4">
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
                  <Link href="~/wallet">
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
    </div>
  );
}
