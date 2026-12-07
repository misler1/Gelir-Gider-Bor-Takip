import { Link, useLocation } from "wouter";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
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
  const filters = useDateFilters();
  const period = filters.period("expense");
  const wallet = useWallet();
  const { data: allEntries = [], isLoading, isError } = wallet.expenses;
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
              entries.map((e) => (
                <TableRow key={e.id}>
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
                            amount: toCents(e.amount), requestId: crypto.randomUUID(),
                          }, { onError: (error) => toast({ title: error.message, variant: "destructive" }) });
                        }
                      }}
                    />
                  </TableCell>
                  <TableCell>
                    {e.expenseName}
                    {e.label && <Badge variant="secondary" className="ml-2">{e.label}</Badge>}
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
                        <Button size="icon" variant="ghost">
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
              ))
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
    </Layout>
  );
}
