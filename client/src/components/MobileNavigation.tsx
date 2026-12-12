import { Ellipsis } from "lucide-react";
import { Link, useLocation } from "wouter";
import { isNavigationActive, mainNavigation, moreNavigation } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const tabs = [...mainNavigation, { href: "/more", icon: Ellipsis, label: "Diğer" }];

export function MobileNavigation() {
  const [location] = useLocation();

  return (
    <nav aria-label="Ana gezinme"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1">
        {tabs.map(({ href, icon: Icon, label }) => {
          const active = isNavigationActive(location, href)
            || (href === "/more" && moreNavigation.some((item) => isNavigationActive(location, item.href)));
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-center text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                active ? "text-primary" : "text-muted-foreground",
              )}>
              <span className={cn("grid h-7 w-11 place-items-center rounded-full", active && "bg-primary/10")}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="whitespace-nowrap">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
