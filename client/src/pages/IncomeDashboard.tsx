import { Link, useLocation } from "wouter";
import { useState } from "react";
import { MovementLabelBadge } from "@/components/MovementLabelBadge";
import { MovementLabelFilter } from "@/components/MovementLabelFilter";
import {
  useUpdateIncomeEntry,
  useDeleteIncome,
} from "@/hooks/use-incomes";

import { Layout } from "@/components/Layout";
import { CalendarPeriod } from "@/components/CalendarPeriod";
import { useDateFilters } from "@/components/DateFilters";
import { useWallet } from "@/hooks/use-wallet";
import { dateKey, displayDate, formatMoney, movementEditPath, periodLabel, summarizeWallet, todayKey, toCents } from "@/lib/ledger";
import { StatCard } from "@/components/StatCard";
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
import { useToast } from "@/hooks/use-toast";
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

import {
  Plus,
  Wallet,
  TrendingUp,
  Trash2,
  Edit2,
} from "lucide-react";

export default function IncomeDashboard() {
  const [label, setLabel] = useState("");
  const filters = useDateFilters();
  const period = filters.period("income");
  const wallet = useWallet();
  const { data: allEntries = [], isLoading, isError } = wallet.incomes;
  const { mutate: updateEntry } = useUpdateIncomeEntry();
  const { mutate: deleteIncome } = useDeleteIncome();
  const { toast } = useToast();

  const days = allEntries.map((entry) => dateKey(entry.date));
  const monthEntries = allEntries.filter((_, index) => days[index].slice(0, 7) === period);
  const filteredEntries = monthEntries.filter((entry) => !label || entry.label === label);
  const planned = filteredEntries.reduce((sum, entry) => sum + toCents(entry.amount), 0);
  const settled = filteredEntries.filter((entry) => entry.isReceived)
    .reduce((sum, entry) => sum + toCents(entry.amount), 0);
  const { balance } = summarizeWallet(wallet.movements, todayKey());
  const balanceText = wallet.isLoading || wallet.isError ? "—" : formatMoney(balance);

  /* -------------------- HANDLERS -------------------- */
  const [, setLocation] = useLocation();

  const handleToggleReceived = (id: number, current: boolean) => {
    updateEntry({ id, isReceived: !current });
  };

  const handleDelete = (incomeId: number) => {
    deleteIncome(incomeId, {
      onSuccess: () =>
        toast({
          title: "Gelir silindi",
          description: "Bu gelire bağlı tüm dönem kayıtları silindi.",
        }),
      onError: (error) =>
        toast({
          title: "Gelir silinemedi",
          description: error.message,
          variant: "destructive",
        }),
    });
  };

  /* -------------------- UI -------------------- */
  return (
    <Layout>
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Gelenler</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <CalendarPeriod period={period} days={days} onChange={(value) => filters.setPeriod("income", value)} />
          <Link href="/income/add">
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Gelir ekle
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard title="Planlanan gelir" value={isLoading || isError ? "—" : formatMoney(planned)} icon={TrendingUp} />
        <StatCard title="Tahsil edilen" value={isLoading || isError ? "—" : formatMoney(settled)} icon={TrendingUp} />
        <Link href="/wallet" className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
          <StatCard title="Cüzdan bakiyesi" value={balanceText} icon={Wallet} variant={balance < 0 ? "danger" : "default"} />
        </Link>
      </div>

      {/* TABLE */}
      <div className="bg-card rounded-xl border mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b font-semibold">
          {periodLabel(period)}
          <MovementLabelFilter entries={allEntries} value={label} onChange={setLabel} />
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tahsil edildi</TableHead>
              <TableHead>Gelir</TableHead>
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
                <TableCell colSpan={5} className="text-center py-6">
                  Yükleniyor…
                </TableCell>
              </TableRow>
            ) : filteredEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6">
                  Bu ay için gelir kaydı yok.
                </TableCell>
              </TableRow>
            ) : (
              filteredEntries.map((entry) => (
                <TableRow key={entry.id} tone="income" record>
                  <TableCell>
                    <Checkbox
                      aria-label={"Tahsil edildi: " + entry.incomeName}
                      checked={entry.isReceived || false}
                      onCheckedChange={() =>
                        handleToggleReceived(entry.id, !!entry.isReceived)
                      }
                    />
                  </TableCell>
                  <TableCell>
                    {entry.incomeName}
                    <MovementLabelBadge label={entry.label} />
                  </TableCell>
                  <TableCell>
                    {displayDate(dateKey(entry.date))}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatMoney(toCents(entry.amount))}
                    {entry.advanceDeduction && (
                      <p className="text-xs text-muted-foreground">Avans kesintisi {formatMoney(toCents(entry.advanceDeduction))}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Geliri düzenle: ${entry.incomeName}`}
                        onClick={() => {
                          if (entry.incomeId !== null) setLocation(movementEditPath("income", entry.incomeId, entry.id));
                        }}
                      >
                        <Edit2 className="w-4 h-4 text-muted-foreground" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Geliri sil: ${entry.incomeName}`}>
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Gelir silinsin mi?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Bu gelire bağlı tüm dönem kayıtları silinecek.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-red-600"
                              onClick={() =>
                                entry.incomeId && handleDelete(entry.incomeId)
                              }
                            >
                              Sil
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Layout>
  );
}
