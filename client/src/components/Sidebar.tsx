import { Link, useLocation } from "wouter";
import { LockKeyhole, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppBrand } from "@/components/AppBrand";
import { useAccess } from "@/lib/access";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { recordRowHeight } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { isNavigationActive, mainNavigation, moreNavigation, navigationHref } from "@/lib/navigation";

export function Sidebar() {
  const [location] = useLocation();
  return (
    <aside className="hidden min-h-screen w-64 shrink-0 flex-col border-r border-border bg-card md:flex">
      <AppBrand className="px-6 pb-4 pt-8" />

      <nav className="flex-1 px-4 py-4 space-y-2">
        {[...mainNavigation, ...moreNavigation].map((item) => {
          const isActive = isNavigationActive(location, item.href);
          return (
            <Link
              key={item.href}
              href={navigationHref(item.href)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-4 rounded-xl transition-all duration-200 cursor-pointer group",
                recordRowHeight,
                isActive
                  ? "bg-primary text-primary-foreground shadow-md shadow-primary/20"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <item.icon
                className={cn(
                  "w-5 h-5 transition-transform",
                  isActive ? "scale-105" : "group-hover:scale-110"
                )}
              />
              <span className="font-medium text-sm">{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="space-y-1 border-t border-border p-4">
        <AccountActions />
      </div>
    </aside>
  );
}

export function AccountActions() {
  const { status, submit } = useAccess();
  const { toast } = useToast();
  const access = useMutation({
    mutationFn: (action: "logout" | "scenarios/lock") => submit(action),
    onError: (error) => toast({ title: error.message, variant: "destructive" }),
  });

  return (
    <>
        {status?.scenariosUntil && (
          <Button variant="ghost" className="w-full justify-start" disabled={access.isPending}
            onClick={() => access.mutate("scenarios/lock")}>
            <LockKeyhole aria-hidden="true" /> Senaryoları kilitle
          </Button>
        )}
        <Button variant="ghost" className="w-full justify-start" disabled={access.isPending}
          onClick={() => access.mutate("logout")}>
          <LogOut aria-hidden="true" /> Çıkış yap
        </Button>
    </>
  );
}
