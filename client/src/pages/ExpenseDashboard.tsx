import { Link, useLocation } from "wouter";
import { Fragment, useState } from "react";
import { nanoid } from "nanoid";
import { MovementLabelBadge } from "@/components/MovementLabelBadge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MovementLabelFilter } from "@/components/MovementLabelFilter";
import { bankPaymentAmountPattern } from "@shared/bank-debt";
import {
  useUpdateExpenseEntry,
  useDeleteExpense,
} from "@/hooks/use-expenses";
import { Layout } from "@/components/Layout";
import { CalendarPeriod } from "@/components/CalendarPeriod";
import { useDateFilters } from "@/components/DateFilters";
import { useWallet } from "@/hooks/use-wallet";
import { usePayBank } from "@/hooks/use-banks";
import { useCreditCards } from "@/hooks/use-credit-cards";
import { CardActivityTable, CardPurchaseDialog } from "@/components/CardPurchases";
import { useToast } from "@/hooks/use-toast";
import { dateKey, displayDate, formatMoney, movementEditPath, periodLabel, summarizeWallet, todayKey, toCents } from "@/lib/ledger";
import { StatCard } from "@/components/StatCard";
import {
  Plus,
  CreditCard,
  TrendingDown,
  Trash2,
  Wallet,
  Edit2,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function ExpenseDashboard() {
  const [label, setLabel] = useState("");
  const [payment, setPayment] = useState<{ id: number; title: string; estimate: string; early: boolean }>();
  const [actual, setActual] = useState<string>();
  const [expandedCard, setExpandedCard] = useState<number>();
  const [purchaseCard, setPurchaseCard] = useState<number>();
  const filters = useDateFilters();
  const period = filters.period("expense");
  const wallet = useWallet();
  const { data: allEntries = [], isLoading, isError } = wallet.expenses;
  const cards = useCreditCards();
  const { mutate: updateEntry, isPending: isUpdating } = useUpdateExpenseEntry();
  const { mutate: deleteExpense } = useDeleteExpense();
  const { mutate: payBank, isPending: isPaying } = usePayBank();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const days = allEntries.map((entry) => dateKey(entry.date));
  const entries = allEntries.filter((entry, index) => days[index].slice(0, 7) === period && (!label || entry.label === label));
  const planned = entries.reduce((sum, entry) => sum + toCents(entry.amount), 0);
  const settled = entries.filter((entry) => entry.isPaid)
    .reduce((sum, entry) => sum + toCents(entry.amount), 0);
  const cardEntries = new Map<number, typeof entries>();
  const visibleEntries = entries.filter((entry) => {
    if (!entry.cardId) return true;
    const existing = cardEntries.get(entry.cardId);
    if (existing) { existing.push(entry); return false; }
    cardEntries.set(entry.cardId, [entry]);
    return true;
  });
  const { balance } = summarizeWallet(wallet.movements, todayKey());
  const balanceText = wallet.isLoading || wallet.isError ? "—" : formatMoney(balance);

  /* -------------------- UI -------------------- */
  return (
    <Layout>
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Gidenler</h1>
        </div>

        {/* AY + YIL */}
        <div className="flex flex-wrap items-center gap-3">
          <CalendarPeriod period={period} days={days} onChange={(value) => filters.setPeriod("expense", value)} />
          <Link href="/expenses/add">
            <Button className="bg-rose-600 text-white">
              <Plus className="w-4 h-4 mr-2" />
              Gider Ekle
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard title="Planlanan gider" value={isLoading || isError ? "—" : formatMoney(planned)} icon={TrendingDown} />
        <StatCard title="Ödenen" value={isLoading || isError ? "—" : formatMoney(settled)} icon={CreditCard} />
        <Link href="/wallet" className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
          <StatCard title="Cüzdan bakiyesi" value={balanceText} icon={Wallet} variant={balance < 0 ? "danger" : "default"} />
        </Link>
      </div>

      {/* TABLE */}
      <div className="bg-card rounded-2xl border mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 p-6 border-b font-semibold">
          {periodLabel(period)}
          <MovementLabelFilter entries={allEntries} value={label} onChange={setLabel} />
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ödendi</TableHead>
              <TableHead>Ad</TableHead>
              <TableHead>Tarih</TableHead>
              <TableHead className="text-right">Tutar</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>

          <TableBody>
            {isError ? (
              <TableRow><TableCell colSpan={5} className="py-6 text-center">Kayıtlar yüklenemedi.</TableCell></TableRow>
            ) : isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">
                  Yükleniyor...
                </TableCell>
              </TableRow>
            ) : entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">
                  Kayıt yok
                </TableCell>
              </TableRow>
            ) : (
              visibleEntries.map((e) => {
                if (e.cardId) {
                  const id = e.cardId;
                  const group = cardEntries.get(id)!;
                  const total = group.reduce((sum, entry) => sum + toCents(entry.amount), 0);
                  const remaining = group.reduce((sum, entry) => sum + (entry.isPaid ? 0 : toCents(entry.amount)), 0);
                  const expanded = expandedCard === id;
                  const statementDays = new Set(group.map((entry) => entry.cardClosesOn));
                  const statements = cards.data?.find((card) => card.id === id)?.statements
                    .filter((statement) => statementDays.has(statement.closesOn));
                  const dueDays = [...new Set(group.map((entry) => dateKey(entry.date)))];
                  return (
                    <Fragment key={`card-${id}`}>
                      <TableRow tone="expense" record>
                        <TableCell className="text-xs">{remaining === 0 ? "Ödendi" : remaining < total ? "Kısmen ödendi" : "Bekliyor"}</TableCell>
                        <TableCell>
                          <button type="button" aria-expanded={expanded} aria-controls={`card-expenses-${id}`}
                            onClick={() => setExpandedCard(expanded ? undefined : id)}
                            className="inline-flex items-center gap-1 rounded text-left font-semibold hover:underline">
                            {e.expenseName}<ChevronDown className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
                          </button>
                          <MovementLabelBadge label={e.label} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{dueDays.map(displayDate).join(" · ")}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {formatMoney(total)}
                          {remaining > 0 && remaining < total && <p className="text-xs text-muted-foreground">Kalan {formatMoney(remaining)}</p>}
                        </TableCell>
                        <TableCell />
                      </TableRow>
                      {expanded && <TableRow id={`card-expenses-${id}`} className="bg-muted/30 hover:bg-muted/30">
                        <TableCell colSpan={5} className="p-4">
                          <div className="space-y-4">
                            <Button size="sm" variant="outline" onClick={() => setPurchaseCard(id)}><Plus className="mr-1 size-4" />Harcama ekle</Button>
                            {cards.isPending && <p role="status">Harcamalar yükleniyor…</p>}
                            {cards.isError && <p role="alert">Kart harcamaları yüklenemedi.</p>}
                            {statements?.map((statement) => <div key={statement.closesOn}>
                              {statements.length > 1 && <p className="text-sm font-medium">Hesap kesimi {displayDate(statement.closesOn)}</p>}
                              <CardActivityTable rows={statement.purchases} />
                            </div>)}
                          </div>
                        </TableCell>
                      </TableRow>}
                    </Fragment>
                  );
                }
                return (
                <TableRow key={e.id} tone="expense" record>
                  <TableCell>
                    <Checkbox
                      aria-label={"Ödendi: " + e.expenseName}
                      checked={e.isPaid ?? false}
                      disabled={!!e.bankId && (!e.bankMonth || isPaying)}
                      onCheckedChange={() => {
                        if (!e.bankId) {
                          if (e.canEnterActualPayment) {
                            setActual(undefined);
                            setPayment({ id: e.id, title: e.expenseName, estimate: e.earlyAmount ?? e.amount, early: !!e.earlyAmount });
                            return;
                          }
                          updateEntry({ id: e.id, isPaid: !e.isPaid });
                        } else if (e.bankMonth) {
                          payBank({
                            id: e.bankId, kind: "installment", month: e.bankMonth,
                            amount: toCents(e.amount), requestId: nanoid(),
                          }, { onError: (error) => toast({ title: error.message, variant: "destructive" }) });
                        }
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    {e.expenseName}
                    <MovementLabelBadge label={e.label} />
                  </TableCell>
                  <TableCell>
                    {displayDate(dateKey(e.date))}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatMoney(toCents(e.amount))}
                    {e.earlyAmount && (
                      <p className="text-xs text-muted-foreground">Erken ödeme tahmini {formatMoney(toCents(e.earlyAmount))}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {e.bankId ? (
                      e.bankMonth && <Button asChild size="sm" variant="ghost"><Link href={`/banks/${e.bankId}/plan`}>Banka planı</Link></Button>
                    ) : (
                    <>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Gideri düzenle: ${e.expenseName}`}
                      onClick={() => {
                        if (e.expenseId !== null) setLocation(movementEditPath("expense", e.expenseId, e.id));
                      }}
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="icon" variant="ghost" aria-label={`Gideri sil: ${e.expenseName}`}>
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Silinsin mi?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Tüm ileri kayıtlar silinir.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-red-600"
                            onClick={() => {
                              if (e.expenseId !== null) deleteExpense(e.expenseId);
                            }}
                          >
                            Sil
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    </>
                    )}
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!payment} onOpenChange={(open) => { if (!open && !isUpdating) setPayment(undefined); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{payment?.title}</DialogTitle>
            <DialogDescription>
              {payment?.early ? "Bugün için tahmini erken ödeme tutarı gösteriliyor. Bankanın tahsil ettiği tutarı girebilirsin."
                : "Bankanın tahsil ettiği tutarı kontrol et."}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (!payment || isUpdating || (actual !== undefined && !bankPaymentAmountPattern.test(actual.trim()))) return;
            updateEntry({ id: payment.id, isPaid: true, actualPayment: actual }, {
              onSuccess: () => setPayment(undefined),
              onError: (error) => toast({ title: error.message, variant: "destructive" }),
            });
          }}>
            <div className="space-y-2">
              <Label htmlFor="actual-payment">Ödenen tutar (₺)</Label>
              <Input id="actual-payment" inputMode="decimal" value={actual ?? payment?.estimate ?? ""}
                onChange={(event) => setActual(event.currentTarget.value)} />
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" disabled={isUpdating} onClick={() => setPayment(undefined)}>Vazgeç</Button>
              <Button disabled={isUpdating || (actual !== undefined && !bankPaymentAmountPattern.test(actual.trim()))}>Ödemeyi kaydet</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {purchaseCard !== undefined && <CardPurchaseDialog cardId={purchaseCard} onClose={() => setPurchaseCard(undefined)} />}
    </Layout>
  );
}
