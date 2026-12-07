import { useContext } from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowDownLeft,
  Wallet,
  CreditCard,
  Landmark,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ScenarioContext } from "@/lib/scenario";
import { AppBrand } from "@/components/AppBrand";

const items = [
  { href: "/wallet", icon: Wallet, label: "Hesap (Cüzdan)" },
  { href: "/income", icon: ArrowDownLeft, label: "Gelenler" },
  { href: "/expenses", icon: CreditCard, label: "Gidenler" },
  { href: "/banks", icon: Landmark, label: "Bankalar ve borçlar" },
  { href: "/scenarios", icon: Layers, label: "Senaryolar" },
];

export function Sidebar({ mobile = false, onNavigate }: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const [location] = useLocation();
  const scenario = useContext(ScenarioContext);

  return (
    <aside className={cn("flex-col border-r border-border bg-card", mobile ? "flex h-full w-full" : "hidden min-h-screen w-64 md:flex")}>
      <AppBrand className="px-6 pb-4 pt-8" />

      <nav className="flex-1 px-4 py-4 space-y-2">
        {items.map((item) => {
          const home = scenario ? "/wallet" : "/income";
          const isActive = location.startsWith(item.href) || (location === "/" && item.href === home);
          return (
            <Link
              key={item.href}
              href={item.href === "/scenarios" ? "~/scenarios" : item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 cursor-pointer group",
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
    </aside>
  );
}
