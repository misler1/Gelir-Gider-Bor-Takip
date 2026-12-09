import { Link } from "wouter";
import { addMonths, format, getDaysInMonth, parseISO, setDate } from "date-fns";
import { ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Plus, Wallet as WalletIcon } from "lucide-react";
import { Layout } from "@/components/Layout";
import { useDateFilters } from "@/components/DateFilters";
import { StatCard } from "@/components/StatCard";
import { Badge } from "@/components/ui/badge";
import { MovementLabelBadge } from "@/components/MovementLabelBadge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useWallet } from "@/hooks/use-wallet";
import { displayDate, expectedMonthLedger, formatMoney, periodLabel, summarizeMonth, summarizeWallet, todayKey } from "@/lib/ledger";

function WalletScreen({ expected }: { expected: boolean }) {
  const today = todayKey();
  const { walletDate: { day, preferredDay }, setWalletDate } = useDateFilters();
  const { movements, isLoading, isError } = useWallet();
  const through = expected ? day : today;
  const summary = summarizeWallet(movements, through, expected);
  const period = through.slice(0, 7);
  const monthly = expected && period ? summarizeMonth(movements, period) : null;
  const monthLedger = expected && period ? expectedMonthLedger(movements, period) : null;
  const rows = monthLedger?.rows ?? summary.rows;

  function moveMonth(offset: -1 | 1) {
    const nextMonth = addMonths(parseISO(`${period}-01`), offset);
    const nextDay = Math.min(preferredDay, getDaysInMonth(nextMonth));
    setWalletDate({ day: format(setDate(nextMonth, nextDay), "yyyy-MM-dd"), preferredDay });
  }

  return (
    <Layout>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{expected ? "Beklenen bakiye" : "Hesap (Cüzdan)"}</h1>
        <div className="flex flex-wrap gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline"><Plus aria-hidden="true" /> Kayıt ekle</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild><Link href="/income/add">Gelir ekle</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href="/expenses/add">Gider ekle</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href="/banks/add">Banka borcu ekle</Link></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button asChild variant={expected ? "outline" : "default"}>
            <Link href={expected ? "/wallet" : "/wallet/expected"}>
              {expected ? <WalletIcon className="mr-2 h-4 w-4" /> : <CalendarDays className="mr-2 h-4 w-4" />}
              {expected ? "Cüzdana dön" : "Gelecek Dönemler"}
            </Link>
          </Button>
        </div>
      </div>

      {expected && (
        <section className="rounded-xl border bg-card p-4 sm:p-5">
          <Label htmlFor="wallet-date">Bakiye tarihi</Label>
          <div className="mt-2 flex items-center gap-2">
            <Button
              type="button"
              aria-label="Önceki ay"
              title="Önceki ay"
              size="icon"
              variant="outline"
              className="shrink-0"
              disabled={!day || period === "0001-01"}
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Input
              id="wallet-date"
              className="w-44 min-w-0"
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={day}
              onChange={(event) => {
                const selection = event.currentTarget.validity.valid ? event.currentTarget.value : "";
                setWalletDate({ day: selection, preferredDay: Number(selection.slice(-2)) });
              }}
            />
            <Button
              type="button"
              aria-label="Sonraki ay"
              title="Sonraki ay"
              size="icon"
              variant="outline"
              className="shrink-0"
              disabled={!day || period === "9999-12"}
              onClick={() => moveMonth(1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Gün sonu bakiyesi seçilen tarihe kadar hesaplanır. Ay kartları seçilen ayın tamamını gösterir.
          </p>
        </section>
      )}

      {isError ? (
        <p role="alert" className="rounded-xl border bg-card p-4">Hesap hareketleri yüklenemedi.</p>
      ) : isLoading ? (
        <p role="status" className="text-muted-foreground">Hesap hareketleri yükleniyor…</p>
      ) : !through ? (
        <p role="status" className="text-muted-foreground">Bakiyeyi görmek için bir tarih seçin.</p>
      ) : (
        <>
          <div className={`grid gap-4 ${expected ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
            <StatCard
              title={expected ? "Gün sonu bakiyesi" : "Mevcut bakiye"}
              value={formatMoney(summary.balance)}
              description={expected ? displayDate(through) : "Bugüne kadar tahsil edilen gelirler − ödenen giderler"}
              icon={WalletIcon}
              variant={summary.balance < 0 ? "danger" : "default"}
            />
            <StatCard title={expected ? "Beklenen gelen" : "Toplam gelen"} value={formatMoney(monthly?.incoming ?? summary.incoming)} icon={ArrowDownLeft} variant="success" />
            <StatCard title={expected ? "Beklenen giden" : "Toplam giden"} value={formatMoney(monthly?.outgoing ?? summary.outgoing)} icon={ArrowUpRight} variant="neutral" />
            {monthly && (
              <StatCard
                title="Ay bakiyesi"
                value={formatMoney(monthly.balance)}
                description={periodLabel(period)}
                icon={CalendarDays}
                variant={monthly.balance < 0 ? "danger" : "default"}
              />
            )}
          </div>

          <section className="overflow-hidden rounded-xl border bg-card">
            <h2 className="border-b p-4 font-semibold">{monthLedger ? `${periodLabel(period)} · Beklenen hareketler` : "Hesap hareketleri"}</h2>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarih</TableHead>
                  <TableHead>Hareket</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead className="text-right">Tutar</TableHead>
                  <TableHead className="text-right">İşlem sonrası bakiye</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthLedger && (
                  <TableRow record className="bg-muted/40 font-medium">
                    <TableCell className="whitespace-nowrap">{displayDate(`${period}-01`)}</TableCell>
                    <TableCell colSpan={3}>Önceki aydan devreden bakiye</TableCell>
                    <TableCell className={`whitespace-nowrap text-right tabular-nums ${monthLedger.carry < 0 ? "text-destructive" : monthLedger.carry > 0 ? "text-emerald-700 dark:text-emerald-400" : ""}`}>
                      {monthLedger.carry > 0 && "+"}{formatMoney(monthLedger.carry)}
                    </TableCell>
                  </TableRow>
                )}
                {rows.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="p-6 text-center text-muted-foreground">{monthLedger ? "Bu ay bekleyen hareket yok." : "Hesap hareketi yok."}</TableCell></TableRow>
                )}
                {rows.map((row) => {
                  const income = row.kind === "income";
                  return (
                    <TableRow key={`${row.kind}-${row.id}`} tone={row.kind} record>
                      <TableCell className="whitespace-nowrap">{displayDate(row.day)}</TableCell>
                      <TableCell className="font-medium">
                        {row.detailPath ? (
                          <Link href={row.detailPath} className="text-primary underline-offset-4 hover:underline">
                            {row.name}
                          </Link>
                        ) : row.name}
                        <MovementLabelBadge label={row.label} />
                      </TableCell>
                      <TableCell>
                        <Badge variant={row.settledDay ? "secondary" : "outline"}>
                          {row.settledDay ? (income ? "Tahsil edildi" : "Ödendi") : (income ? "Beklenen gelir" : "Beklenen gider")}
                        </Badge>
                      </TableCell>
                      <TableCell className={`whitespace-nowrap text-right tabular-nums ${income ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}`}>
                        {formatMoney(income ? row.cents : -row.cents)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">{formatMoney(row.balance)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </section>
        </>
      )}
    </Layout>
  );
}

export function Wallet() {
  return <WalletScreen expected={false} />;
}

export function ExpectedWallet() {
  return <WalletScreen expected />;
}
