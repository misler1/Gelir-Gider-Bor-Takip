import { Fragment, useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { displayDate, formatMoney } from "@/lib/ledger";
import {
  bankPaymentAmountPattern, paymentOverride, type BankInstallment, type BankPaymentOverride,
  type BankPaymentOverrides, type BankProjection,
} from "../../../shared/bank-debt";

export function BankInstallments({ projection, overrides, pending = false, isDraft = false, external = false, onChange, onPay, onEditingChange }: {
  projection: BankProjection;
  overrides: BankPaymentOverrides;
  pending?: boolean;
  isDraft?: boolean;
  external?: boolean;
  onChange?: (month: string, value: BankPaymentOverride | null) => void | Promise<unknown>;
  onPay?: (row: BankInstallment) => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { toast } = useToast();
  const [edit, setEdit] = useState<(BankPaymentOverride & { month: string }) | null>(null);
  const isEditing = edit !== null;
  useEffect(() => {
    onEditingChange?.(isEditing);
    return () => onEditingChange?.(false);
  }, [isEditing, onEditingChange]);

  async function apply(value: BankPaymentOverride | null) {
    if (!edit || !onChange) return;
    if (value && !bankPaymentAmountPattern.test(value.amount.trim())) {
      toast({ title: "Geçerli bir taksit tutarı girin.", variant: "destructive" });
      return;
    }
    try {
      await onChange(edit.month, value ? { ...value, amount: value.amount.trim() } : null);
      setEdit(null);
    } catch {
      toast({ title: "Taksit güncellenemedi.", variant: "destructive" });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (edit) void apply({ amount: edit.amount, scope: edit.scope });
  }

  const payoff = external ? projection.rows[0] : undefined;
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
        <h2 className="font-semibold">{external ? "Kapatma hesabı" : isDraft ? "Ödeme planı önizlemesi" : "Planlanan taksitler"}</h2>
        {payoff ? (
          <p className="text-sm">Tahmini kapatma tutarı <strong className="ml-1 tabular-nums">{formatMoney(payoff.payment)}</strong></p>
        ) : projection.closingDay && (
          <p className="text-sm text-muted-foreground">
            {projection.rows.filter((row) => row.payment > 0).length} ödeme · Tahmini kapanış {displayDate(projection.closingDay)}
          </p>
        )}
      </header>
      {isDraft && !external && (
        <p className="px-4 pt-3 text-sm text-muted-foreground">
          Taksit değişiklikleri bankayı kaydettiğinde Gidenler ve Gelecek Dönemler ekranlarına yansır.
        </p>
      )}
      {projection.hasRemainder && (
        <p role="status" className="flex items-center gap-2 p-4 text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Girilen tutarlarla borç 360 ay içinde kapanmıyor.
        </p>
      )}
      {external && !payoff ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          Bugünkü borç <strong className="ml-1 tabular-nums">{formatMoney(projection.currentDebt)}</strong>
        </p>
      ) : <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{external ? "İşlem" : "Taksit"}</TableHead>
            <TableHead>Vade</TableHead>
            <TableHead className="text-right">Başlangıç borcu</TableHead>
            <TableHead className="text-right">Faiz</TableHead>
            <TableHead className="text-right">BSMV</TableHead>
            <TableHead className="text-right">KKDF</TableHead>
            <TableHead className="text-right">Ödeme</TableHead>
            <TableHead className="text-right">Kalan borç</TableHead>
            {onPay && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {projection.rows.length === 0 && (
            <TableRow><TableCell colSpan={onPay ? 9 : 8} className="p-6 text-center">Planlanan taksit yok.</TableCell></TableRow>
          )}
          {projection.rows.map((row, index) => {
            const value = overrides[row.month];
            const override = value === undefined ? undefined : paymentOverride(value);
            return (
              <Fragment key={row.month}>
                <TableRow tone="expense" record>
                  <TableCell className="whitespace-nowrap">{external ? "Kapatma" : `${index + 1}. ay`}</TableCell>
                  <TableCell className="whitespace-nowrap">{displayDate(row.day)}</TableCell>
                  {[row.startingDebt, row.interest, row.bsmv, row.kkdf].map((amount, column) => (
                    <TableCell key={column} className="whitespace-nowrap text-right tabular-nums">{formatMoney(amount)}</TableCell>
                  ))}
                  <TableCell className="text-right">
                  {onChange ? <div className="flex flex-col items-end whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-7"
                        disabled={pending || edit?.month === row.month}
                        aria-label={`${displayDate(row.day)} taksit tutarını düzenle`}
                        onClick={() => setEdit({
                          month: row.month,
                          amount: override?.amount ?? (row.payment / 100).toFixed(2),
                          scope: override?.scope ?? "month",
                        })}
                      >
                        {formatMoney(row.payment)} <Pencil className="ml-1 h-3.5 w-3.5" /> Düzenle
                      </Button>
                      {override && (
                        <span className="px-3 text-xs text-muted-foreground">
                          {override.scope === "following" ? "Bu ay ve sonrası" : "Yalnızca bu ay"}
                        </span>
                      )}
                  </div> : formatMoney(row.payment)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">{formatMoney(row.remainingDebt)}</TableCell>
                  {onPay && (
                    <TableCell className="text-right">
                      {row.payment > 0 && (
                        <Button variant="outline" size="sm" disabled={pending || !!edit} onClick={() => onPay(row)}>
                          Ödemeyi kaydet
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
                {edit?.month === row.month && (
                  <TableRow className="bg-muted/30">
                    <TableCell colSpan={6} />
                    <TableCell>
                      <form onSubmit={submit} className="mx-auto grid min-w-48 gap-2 text-left">
                        <Input
                          aria-label="Taksit tutarı"
                          inputMode="decimal"
                          autoFocus
                          disabled={pending}
                          className="h-8"
                          value={edit.amount}
                          onChange={(event) => setEdit({ ...edit, amount: event.target.value })}
                        />
                        <select
                          aria-label="Ödemenin uygulanacağı aylar"
                          value={edit.scope}
                          disabled={pending}
                          onChange={(event) => setEdit({ ...edit, scope: event.target.value === "following" ? "following" : "month" })}
                          className="h-8 rounded-md border bg-background px-2 text-sm"
                        >
                          <option value="month">Yalnızca bu ay</option>
                          <option value="following">Bu ay ve sonraki aylar</option>
                        </select>
                        <div className="flex gap-1">
                          <Button size="sm" type="submit" disabled={pending}>{isDraft ? "Uygula" : "Kaydet"}</Button>
                          <Button size="sm" variant="ghost" type="button" disabled={pending} onClick={() => setEdit(null)}>Vazgeç</Button>
                        </div>
                        {override && (
                          <Button size="sm" variant="ghost" type="button" disabled={pending} onClick={() => void apply(null)}>
                            Değişikliği kaldır
                          </Button>
                        )}
                      </form>
                    </TableCell>
                    <TableCell colSpan={onPay ? 2 : 1} />
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>}
    </section>
  );
}
