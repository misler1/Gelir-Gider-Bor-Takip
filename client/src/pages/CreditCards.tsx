import { useId, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, CalendarDays, CreditCard, Edit2, Plus, Trash2, Wallet } from "lucide-react";
import { nanoid } from "nanoid";
import { billingDates, creditCardInput, type CardActivity, type CardStatement, type CreditCardAccount } from "@shared/credit-cards";
import { bankPaymentAmountPattern } from "@shared/bank-debt";
import { Layout } from "@/components/Layout";
import { StatCard } from "@/components/StatCard";
import { CardActivityTable, CardPurchaseDialog } from "@/components/CardPurchases";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreditCards, useSaveCardChange } from "@/hooks/use-credit-cards";
import { displayDate, formatMoney, periodLabel, todayKey, toCents } from "@/lib/ledger";

const balanceOf = (card: CreditCardAccount) => card.statements.reduce((sum, statement) => sum + statement.remaining, 0);

function CardTermsDialog({ card, onClose, onSaved }: { card?: CreditCardAccount; onClose: () => void; onSaved: (id: number) => void }) {
  const save = useSaveCardChange();
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  const fields = [
    { key: "name", label: "Kart adı", value: card?.name, length: 120, required: true },
    { key: "bank", label: "Banka", value: card?.bank, length: 120, required: true },
    { key: "closingDay", label: "Hesap kesim günü", value: card?.closingDay, day: true, required: true },
    { key: "dueDay", label: "Son ödeme günü", value: card?.dueDay, day: true, required: true },
    { key: "limit", label: "Kart limiti (₺)", value: card?.limit == null ? "" : card.limit / 100, decimal: true },
    { key: "lastFour", label: "Kartın son 4 hanesi", value: card?.lastFour, length: 4, digits: true },
    { key: "interestRate", label: "Aylık akdi faiz (%)", value: card?.interestRate, decimal: true },
    { key: "lateRate", label: "Aylık gecikme faizi (%)", value: card?.lateRate, decimal: true },
  ];
  const title = card ? "Kart bilgilerini düzenle" : "Kredi kartı ekle";
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Ekstre takvimini bankandaki kesim ve ödeme günlerine göre ayarla.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onChange={() => setInvalid(false)} onSubmit={(event) => {
          event.preventDefault();
          if (save.isPending) return;
          const values = new FormData(event.currentTarget);
          const read = (key: string) => String(values.get(key) ?? "").trim();
          const data = {
            name: read("name"), bank: read("bank"), lastFour: read("lastFour") || null,
            closingDay: Number(read("closingDay")), dueDay: Number(read("dueDay")),
            limit: read("limit") || null, interestRate: read("interestRate") || null, lateRate: read("lateRate") || null,
          };
          if (!creditCardInput.safeParse(data).success) {
            setInvalid(true);
            return;
          }
          save.mutate({ method: card ? "PUT" : "POST", path: card ? `/${card.id}` : undefined, data }, {
            onSuccess: (result) => onSaved(card?.id ?? result!.id),
          });
        }}>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <div key={field.key} className="space-y-1">
                <Label htmlFor={id + field.key}>{field.label}</Label>
                <Input id={id + field.key} name={field.key} defaultValue={field.value ?? ""} required={field.required}
                  type={field.day ? "number" : "text"} min={field.day ? 1 : undefined} max={field.day ? 31 : undefined}
                  maxLength={field.length} pattern={field.digits ? "[0-9]{4}" : undefined}
                  inputMode={field.decimal ? "decimal" : field.digits || field.day ? "numeric" : undefined} />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Kısa aylarda ayın son günü kullanılır. Kesim ve ödeme günlerindeki değişiklikler yeni ekstreleri etkiler.
          </p>
          {(invalid || save.error) && <p role="alert" className="text-sm text-destructive">{invalid ? "Kart bilgilerini ve oranları kontrol edin." : save.error?.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Vazgeç</Button>
            <Button disabled={save.isPending}>Kartı kaydet</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CardPaymentDialog({ card, statement, onClose }: { card: CreditCardAccount; statement: CardStatement; onClose: () => void }) {
  const save = useSaveCardChange();
  const id = useId();
  const today = todayKey();
  const [day, setDay] = useState(today);
  const [total, setTotal] = useState(String(statement.remaining / 100));
  const [requestId] = useState(() => nanoid());
  const valid = bankPaymentAmountPattern.test(total.trim()) && toCents(total) > 0 && toCents(total) <= statement.remaining;
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Kart ödemesi kaydet</DialogTitle>
          <DialogDescription>{card.name} · Kalan ekstre borcu {formatMoney(statement.remaining)}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (!valid || save.isPending) return;
          save.mutate({
            method: "POST", path: `/${card.id}/payments`, data: { closesOn: statement.closesOn, cents: total, day, requestId },
          }, { onSuccess: onClose });
        }}>
          <div className="space-y-1">
            <Label htmlFor={id + "-amount"}>Ödenen tutar (₺)</Label>
            <Input id={id + "-amount"} inputMode="decimal" required value={total} onChange={(event) => setTotal(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id + "-date"}>Ödeme tarihi</Label>
            <Input id={id + "-date"} type="date" min="1000-01-01" max={today} required value={day} onChange={(event) => setDay(event.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">Tutar, bu tarihte cüzdan bakiyesinden düşer.</p>
          {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Vazgeç</Button>
            <Button disabled={save.isPending || !valid}>Ödemeyi kaydet</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteCardItem({ card, row, onClose, onDeleted }: { card: CreditCardAccount; row?: CardActivity; onClose: () => void; onDeleted: () => void }) {
  const save = useSaveCardChange();
  const title = row?.kind === "payment" ? "Kart ödemesi silinsin mi?" : row ? "Harcama silinsin mi?" : "Kart silinsin mi?";
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {row?.kind === "payment" ? "Kart borcu ve cüzdan bakiyesi yeniden hesaplanır." : row ? `${row.name} ekstre hareketlerinden kaldırılır.` : card.name}
          </DialogDescription>
        </DialogHeader>
        {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>Vazgeç</Button>
          <Button variant="destructive" disabled={save.isPending} onClick={() => save.mutate({
            method: "DELETE", path: row ? `/${card.id}/activity/${row.id}` : `/${card.id}`,
          }, { onSuccess: onDeleted })}>Sil</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CreditCardDetail() {
  const { id } = useParams();
  const { data, isPending, isError } = useCreditCards();
  const card = data?.find((item) => item.id === Number(id));
  if (isPending) return <Layout><p role="status">Kart yükleniyor…</p></Layout>;
  if (isError || !card) return <Layout><p role="alert">Kredi kartı bulunamadı veya yüklenemedi.</p><Link href="/credit-cards">Kredi kartlarıma dön</Link></Layout>;
  return <CardDetail key={card.id} card={card} />;
}

function CardDetail({ card }: { card: CreditCardAccount }) {
  const [, setLocation] = useLocation();
  const [selected, setSelected] = useState(new URLSearchParams(window.location.search).get("statement") ?? "");
  const [editor, setEditor] = useState<"terms" | "purchase" | "pay" | "delete">();
  const [activity, setActivity] = useState<CardActivity>();
  const statement = card.statements.find((row) => row.closesOn === selected)
    ?? card.statements.find((row) => row.remaining > 0 && row.closesOn <= todayKey())
    ?? card.statements[0];
  const dates = billingDates(card, todayKey(), card.statements);
  const balance = balanceOf(card);
  const overdue = card.statements.filter((row) => row.dueOn < todayKey()).reduce((sum, row) => sum + row.remaining, 0);
  const close = () => { setEditor(undefined); setActivity(undefined); };
  return (
    <Layout>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon"><Link href="/credit-cards" aria-label="Kredi kartlarıma dön"><ArrowLeft className="size-5" /></Link></Button>
          <div><h1 className="text-3xl font-bold">{card.name}</h1><p className="text-sm text-muted-foreground">{card.bank}{card.lastFour && ` · •••• ${card.lastFour}`}</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditor("terms")}>Kartı düzenle</Button>
          <Button onClick={() => setEditor("purchase")}><Plus className="mr-1 size-4" />Harcama ekle</Button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Toplam kalan borç" value={formatMoney(balance)} icon={CreditCard} />
        <StatCard title="Kullanılabilir limit" value={card.limit === null ? "—" : formatMoney(card.limit - balance)} icon={Wallet} />
        <StatCard title="Gecikmiş borç" value={formatMoney(overdue)} icon={CalendarDays} variant={overdue > 0 ? "danger" : "default"} />
      </div>
      <Card>
        <CardHeader><CardTitle>Kart bilgileri</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <div><dt className="text-muted-foreground">Hesap kesim tarihi</dt><dd>{displayDate(dates.closesOn)} · her ayın {card.closingDay}. günü</dd></div>
            <div><dt className="text-muted-foreground">Son ödeme tarihi</dt><dd>{displayDate(dates.dueOn)} · her ayın {card.dueDay}. günü</dd></div>
            <div><dt className="text-muted-foreground">Aylık akdi faiz</dt><dd>{card.interestRate === null ? "—" : `%${card.interestRate.replace(".", ",")}`}</dd></div>
            <div><dt className="text-muted-foreground">Aylık gecikme faizi</dt><dd>{card.lateRate === null ? "—" : `%${card.lateRate.replace(".", ",")}`}</dd></div>
          </dl>
          <p className="text-xs text-muted-foreground">Ekstreye yansıyan faiz ve ücretleri kart harcaması olarak kaydedebilirsin.</p>
        </CardContent>
        {!card.statements.length && <CardFooter><Button variant="outline" onClick={() => setEditor("delete")}><Trash2 className="mr-1 size-4" />Kartı sil</Button></CardFooter>}
      </Card>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Ekstreler</CardTitle>
            {!!card.statements.length && <select aria-label="Ekstre dönemi" value={statement?.closesOn}
              onChange={(event) => setSelected(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
              {card.statements.map((row) => <option key={row.closesOn} value={row.closesOn}>{periodLabel(row.closesOn.slice(0, 7))}</option>)}
            </select>}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {!statement ? <p className="text-sm text-muted-foreground">Henüz kart hareketi yok.</p> : (
            <>
              <div className="grid grid-cols-2 gap-4 rounded-lg bg-muted/50 p-4 text-sm lg:grid-cols-5">
                <div>Hesap kesimi<strong className="block">{displayDate(statement.closesOn)}</strong></div>
                <div>Son ödeme<strong className="block">{displayDate(statement.dueOn)}</strong></div>
                <div>Ekstre tutarı<strong className="block">{formatMoney(statement.total)}</strong></div>
                <div>Ödenen<strong className="block">{formatMoney(statement.paid)}</strong></div>
                <div>Kalan<strong className="block">{formatMoney(statement.remaining)}</strong></div>
              </div>
              {statement.remaining > 0 && <Button variant="outline" onClick={() => setEditor("pay")}><Wallet className="mr-1 size-4" />Ödeme kaydet</Button>}
              <div className="space-y-2">
                <h2 className="font-semibold">Harcamalar</h2>
                <CardActivityTable rows={statement.purchases} actions={(row) => (
                  <>
                    <Button variant="ghost" size="icon" aria-label={`Harcamayı düzenle: ${row.name}`} onClick={() => { setActivity(row); setEditor("purchase"); }}><Edit2 className="size-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Harcamayı sil: ${row.name}`} onClick={() => { setActivity(row); setEditor("delete"); }}><Trash2 className="size-4 text-destructive" /></Button>
                  </>
                )} />
              </div>
              {!!statement.payments.length && <div className="space-y-2">
                <h2 className="font-semibold">Ödemeler</h2>
                <CardActivityTable rows={statement.payments} actions={(row) => (
                  <Button variant="ghost" size="icon" aria-label={`Ödemeyi sil: ${displayDate(row.day)}`} onClick={() => { setActivity(row); setEditor("delete"); }}><Trash2 className="size-4 text-destructive" /></Button>
                )} />
              </div>}
            </>
          )}
        </CardContent>
      </Card>
      {editor === "terms" && <CardTermsDialog card={card} onClose={close} onSaved={close} />}
      {editor === "purchase" && <CardPurchaseDialog cardId={card.id} purchase={activity} onClose={close} />}
      {editor === "pay" && statement && <CardPaymentDialog card={card} statement={statement} onClose={close} />}
      {editor === "delete" && <DeleteCardItem card={card} row={activity} onClose={close} onDeleted={() => { close(); if (!activity) setLocation("/credit-cards"); }} />}
    </Layout>
  );
}

export default function CreditCards() {
  const { data: cards = [], isPending, isError } = useCreditCards();
  const [addCard, setAddCard] = useState(false);
  const [, setLocation] = useLocation();
  return (
    <Layout>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">Kredi Kartlarım</h1>
        <Button onClick={() => setAddCard(true)} className="bg-indigo-600 text-white hover:bg-indigo-700"><Plus className="mr-1 size-4" />Kart ekle</Button>
      </div>
      {isPending && <p role="status">Kartlar yükleniyor…</p>}
      {isError && <p role="alert">Kredi kartları yüklenemedi.</p>}
      {!isPending && !isError && <>
        <div className="grid gap-4 md:grid-cols-2">
          <StatCard title="Toplam kart borcu" value={formatMoney(cards.reduce((sum, card) => sum + balanceOf(card), 0))} icon={CreditCard} />
          <StatCard title="Bu ay kalan ödemeler" value={formatMoney(cards.flatMap((card) => card.statements)
            .filter((row) => row.dueOn.slice(0, 7) === todayKey().slice(0, 7)).reduce((sum, row) => sum + row.remaining, 0))} icon={CalendarDays} />
        </div>
        {!cards.length && <Card><CardContent className="pt-6 text-sm text-muted-foreground">Henüz kredi kartı eklenmemiş.</CardContent></Card>}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => {
            const next = [...card.statements].reverse().find((row) => row.remaining > 0);
            return (
              <Card key={card.id} className="border-indigo-100/80 dark:border-indigo-900">
                <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="size-5 text-indigo-600" />{card.name}</CardTitle>
                  <CardDescription>{card.bank}{card.lastFour && ` · •••• ${card.lastFour}`}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1">
                  <p className="text-xl font-semibold">{formatMoney(balanceOf(card))}</p>
                  <p className="text-sm text-muted-foreground">{next ? `Son ödeme ${displayDate(next.dueOn)}` : "Bekleyen ödeme yok"}</p>
                </CardContent>
                <CardFooter><Button asChild variant="outline"><Link href={`/credit-cards/${card.id}`}>Kartı aç</Link></Button></CardFooter>
              </Card>
            );
          })}
        </div>
      </>}
      {addCard && <CardTermsDialog onClose={() => setAddCard(false)} onSaved={(id) => { setAddCard(false); setLocation(`/credit-cards/${id}`); }} />}
    </Layout>
  );
}
