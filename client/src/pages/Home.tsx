import { ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, Plus, Scale, Wallet } from "lucide-react";
import { Link } from "wouter";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { recordRowHeight } from "@/components/ui/table";
import { useWallet } from "@/hooks/use-wallet";
import { displayDate, formatMoney, periodLabel, summarizeMonth, summarizeWallet, todayKey } from "@/lib/ledger";
import { cn } from "@/lib/utils";
import { dueDay } from "@shared/bank-plan";

export default function Home() {
  const { movements, isLoading, isError } = useWallet();
  const today = todayKey();
  const month = today.slice(0, 7);
  const wallet = summarizeWallet(movements, today);
  const totals = summarizeMonth(movements, month);
  const forecast = summarizeWallet(movements, dueDay(month, 31), true);
  const format = (value: number) => isLoading || isError ? "—" : formatMoney(value);
  const cards = [
    { label: "Toplam gelir", value: totals.incoming, icon: ArrowDownLeft, color: "text-emerald-600 dark:text-emerald-400" },
    { label: "Toplam gider", value: totals.outgoing, icon: ArrowUpRight, color: "text-rose-600 dark:text-rose-400" },
    { label: "Ay farkı", value: totals.balance, icon: Scale, color: "text-primary" },
    { label: "Ay sonu tahmini", value: forecast.balance, icon: CalendarDays, color: "text-primary" },
  ];
  const recent = wallet.rows.slice(0, 5);

  return (
    <Layout>
      <header>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Ana Sayfa</h1>
        <p className="mt-1 text-sm text-muted-foreground">{periodLabel(month)}</p>
      </header>

      <section aria-label="Cüzdan özeti" className="overflow-hidden rounded-3xl bg-[#142c49] p-5 text-white sm:p-7">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-sky-100">Cüzdan bakiyesi</h2>
            <p className="mt-2 break-words text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">{format(wallet.balance)}</p>
          </div>
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10">
            <Wallet className="size-6" aria-hidden="true" />
          </div>
        </div>
        <Link href="/wallet" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-sky-100 hover:text-white focus-visible:outline focus-visible:outline-2">
          Cüzdanı aç <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </section>

      <section aria-label="Bu ayın özeti" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, color }) => (
          <article key={label} className="min-w-0 rounded-2xl border bg-card p-3 sm:p-4">
            <Icon className={cn("size-5", color)} aria-hidden="true" />
            <h2 className="mt-2 text-sm font-medium text-muted-foreground">{label}</h2>
            <p className={cn("mt-0.5 break-words text-base font-semibold tabular-nums sm:text-xl", value < 0 && "text-destructive")}>
              {format(value)}
            </p>
          </article>
        ))}
      </section>

      <div className="grid grid-cols-2 gap-2.5 sm:max-w-md">
        <Button asChild className="h-11"><Link href="/income/add"><Plus aria-hidden="true" />Gelir ekle</Link></Button>
        <Button asChild variant="outline" className="h-11"><Link href="/expenses/add"><Plus aria-hidden="true" />Gider ekle</Link></Button>
      </div>

      <section className="overflow-hidden rounded-2xl border bg-card">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <h2 className="font-semibold">Son işlemler</h2>
          <Link href="/wallet" className="shrink-0 rounded text-sm text-primary underline-offset-4 hover:underline">Tümünü gör</Link>
        </div>
        {isError ? <p role="alert" className="p-4 text-sm text-muted-foreground">Hesap özeti yüklenemedi.</p>
          : isLoading ? <p role="status" className="p-4 text-sm text-muted-foreground">Yükleniyor…</p>
          : recent.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Henüz gerçekleşen işlem yok.</p>
          : (
            <ul className="divide-y divide-border">
              {recent.map((row) => {
                const income = row.kind === "income";
                const Icon = income ? ArrowDownLeft : ArrowUpRight;
                return (
                  <li key={`${row.kind}-${row.id}`} className={`flex items-center gap-2.5 px-4 ${recordRowHeight}`}>
                    <Icon className={cn("size-4 shrink-0", income ? "text-emerald-600 dark:text-emerald-400" : "text-destructive")} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium" title={row.name}>{row.name}</p>
                      <p className="text-xs text-muted-foreground">{displayDate(row.day)}</p>
                    </div>
                    <span className={cn("shrink-0 text-sm font-semibold tabular-nums", income ? "text-emerald-600 dark:text-emerald-400" : "text-destructive")}>
                      {income ? "+" : "−"}{formatMoney(row.cents)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </Layout>
  );
}
