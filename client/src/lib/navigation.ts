import { ArrowDownLeft, CreditCard, House, Landmark, Layers, Receipt, Wallet } from "lucide-react";

export const mainNavigation = [
  { href: "/", icon: House, label: "Ana Sayfa" },
  { href: "/wallet", icon: Wallet, label: "Cüzdan" },
  { href: "/income", icon: ArrowDownLeft, label: "Gelenler" },
  { href: "/expenses", icon: Receipt, label: "Gidenler" },
];

export const moreNavigation = [
  { href: "/banks", icon: Landmark, label: "Bankalar ve borçlar" },
  { href: "/credit-cards", icon: CreditCard, label: "Kredi Kartlarım" },
  { href: "/scenarios", icon: Layers, label: "Senaryolar" },
];

export function isNavigationActive(location: string, href: string) {
  return location === href || (href !== "/" && location.startsWith(href + "/"));
}

export function navigationHref(href: string) {
  return href === "/scenarios" ? "~/scenarios" : href;
}
