import { useId, useState } from "react";
import { Link } from "wouter";
import { billingDates, latestCardPurchaseDay, type CardActivity, type CreditCardAccount } from "@shared/credit-cards";
import { bankPaymentAmountPattern } from "@shared/bank-debt";
import { useCreditCards, useSaveCardChange } from "@/hooks/use-credit-cards";
import { useToast } from "@/hooks/use-toast";
import { displayDate, formatMoney, todayKey, toCents } from "@/lib/ledger";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function cardName(card: CreditCardAccount) {
  return `${card.name} · ${card.bank}${card.lastFour ? ` •••• ${card.lastFour}` : ""}`;
}

export function CardPurchaseDialog({ cardId, purchase, initial, onClose, onSaved }: {
  cardId?: number;
  purchase?: CardActivity;
  initial?: { name?: string; amount?: string; day?: string };
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { data: cards, isPending, isError } = useCreditCards();
  const save = useSaveCardChange();
  const { toast } = useToast();
  const id = useId();
  const [selected, setSelected] = useState(cardId ?? 0);
  const [name, setName] = useState(purchase?.name ?? initial?.name ?? "");
  const [category, setCategory] = useState(purchase?.category ?? "");
  const [day, setDay] = useState(purchase?.day ?? (initial?.day || todayKey()));
  const [total, setTotal] = useState(purchase ? String(purchase.cents / 100) : initial?.amount ?? "");
  const selectedCard = cards?.find((card) => card.id === selected) ?? (!selected && cards?.length === 1 ? cards[0] : undefined);
  const dates = selectedCard && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) && day <= latestCardPurchaseDay
    ? purchase?.day === day ? purchase : billingDates(selectedCard, day, selectedCard.statements)
    : undefined;

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{purchase ? "Kart harcamasını düzenle" : "Kart harcaması ekle"}</DialogTitle>
          <DialogDescription>Harcama, kartın ilgili ekstresine eklenir.</DialogDescription>
        </DialogHeader>
        {!cards?.length ? (
          <>
            <p className="text-sm" role={isError ? "alert" : "status"}>
              {isPending ? "Kartlar yükleniyor…" : isError ? "Kartlar yüklenemedi." : "Harcama eklemek için önce bir kart oluştur."}
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>Vazgeç</Button>
              {!isPending && !isError && <Button asChild><Link href="/credit-cards" onClick={onClose}>Kredi Kartlarım</Link></Button>}
            </DialogFooter>
          </>
        ) : (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending || !selectedCard || !bankPaymentAmountPattern.test(total.trim()) || toCents(total) <= 0 || !name.trim()) return;
            save.mutate({
              method: purchase ? "PUT" : "POST",
              path: `/${selectedCard.id}/purchases${purchase ? `/${purchase.id}` : ""}`,
              data: { name, category, cents: total, day },
            }, {
              onSuccess: () => {
                toast({ title: "Kart harcaması kaydedildi", description: dates ? `Son ödeme ${displayDate(dates.dueOn)}` : undefined });
                onClose();
                onSaved?.();
              },
            });
          }}>
            {!cardId && (
              <div className="space-y-1">
                <Label htmlFor={id + "-card"}>Kredi kartı</Label>
                <select id={id + "-card"} required value={selectedCard?.id ?? ""} onChange={(event) => setSelected(Number(event.target.value))}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="" disabled>Kart seçin</option>
                  {cards.map((card) => <option key={card.id} value={card.id}>{cardName(card)}</option>)}
                </select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor={id + "-name"}>Harcama adı</Label>
              <Input id={id + "-name"} required maxLength={160} placeholder="Örn. Market" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={id + "-amount"}>Tutar (₺)</Label>
                <Input id={id + "-amount"} required inputMode="decimal" value={total} onChange={(event) => setTotal(event.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={id + "-day"}>Harcama tarihi</Label>
                <Input id={id + "-day"} required type="date" min="1000-01-01" max={latestCardPurchaseDay} value={day} onChange={(event) => setDay(event.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor={id + "-category"}>Kategori (isteğe bağlı)</Label>
              <Input id={id + "-category"} maxLength={60} placeholder="Örn. Market, ulaşım" value={category} onChange={(event) => setCategory(event.target.value)} />
            </div>
            {dates && <p className="text-sm text-muted-foreground">Hesap kesimi {displayDate(dates.closesOn)} · Son ödeme {displayDate(dates.dueOn)}</p>}
            {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Vazgeç</Button>
              <Button disabled={save.isPending || !selectedCard || !name.trim() || !bankPaymentAmountPattern.test(total.trim()) || toCents(total) <= 0}>
                Harcamayı kaydet
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CardActivityTable({ rows, actions }: { rows: CardActivity[]; actions?: (row: CardActivity) => React.ReactNode }) {
  return (
    <Table>
      <TableHeader><TableRow>
        <TableHead>Tarih</TableHead><TableHead>İşlem</TableHead><TableHead className="text-right">Tutar</TableHead>
        {actions && <TableHead><span className="sr-only">İşlemler</span></TableHead>}
      </TableRow></TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} tone="expense" record>
            <TableCell>{displayDate(row.day)}</TableCell>
            <TableCell>{row.name}{row.category && <p className="text-xs text-muted-foreground">{row.category}</p>}</TableCell>
            <TableCell className="text-right whitespace-nowrap">{formatMoney(row.cents)}</TableCell>
            {actions && <TableCell className="text-right whitespace-nowrap">{actions(row)}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
