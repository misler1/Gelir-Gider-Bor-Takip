import { Link, useParams } from "wouter";
import { ArrowLeft, CalendarDays, Landmark, Percent } from "lucide-react";
import { nanoid } from "nanoid";
import { Layout } from "@/components/Layout";
import { StatCard } from "@/components/StatCard";
import { BankInstallments } from "@/components/BankInstallments";
import { Button } from "@/components/ui/button";
import { recordRowHeight } from "@/components/ui/table";
import { useBankPlan, useBanks, usePayBank, useUpdateBank } from "@/hooks/use-banks";
import { useToast } from "@/hooks/use-toast";
import { displayDate, formatMoney } from "@/lib/ledger";
import { BANK_INTEREST_TAX, decimal } from "../../../shared/bank-debt";

export default function BankPlan() {
  const { id } = useParams();
  const bankId = Number(id);
  const { data: banks, isLoading } = useBanks();
  const plan = useBankPlan(bankId);
  const { mutateAsync: update, isPending: isUpdating } = useUpdateBank();
  const { mutate: pay, isPending: isPaying } = usePayBank();
  const { toast } = useToast();
  const bank = banks?.find((item) => item.id === bankId);
  const projection = plan.data;

  if (isLoading || plan.isLoading) return <Layout><p role="status">Ödeme planı yükleniyor…</p></Layout>;
  if (!bank || !projection || plan.isError) return <Layout><p role="alert">Ödeme planı yüklenemedi.</p></Layout>;

  const taxPercent = BANK_INTEREST_TAX * 100;

  function recordInstallment(month: string, amount: number) {
    pay({ id: bankId, kind: "installment", month, amount, external: bank!.paidExternally, requestId: nanoid() }, {
      onSuccess: (result) => toast({
        title: result.external ? "Giderlere yansımayan ödeme kaydedildi" : "Taksit kaydedildi",
        description: formatMoney(decimal(result.amount) * 100) + (result.external ? " banka borcundan düşüldü." : " cüzdandan düşüldü."),
      }),
      onError: (error) => toast({ title: error.message, variant: "destructive" }),
    });
  }

  return (
    <Layout>
      <div className="flex items-center gap-3">
        <Button asChild size="icon" variant="ghost">
          <Link href="/banks" aria-label="Bankalara dön"><ArrowLeft className="h-5 w-5" /></Link>
        </Button>
        <h1 className="text-3xl font-bold">{bank.name} ödeme planı</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard title="Bugünkü borç" value={formatMoney(projection.currentDebt)} icon={Landmark} />
        <StatCard title={bank.interestType === "Daily" ? "Günlük net faiz" : "Aylık net faiz"} value={"%" + bank.interestRate.replace(".", ",")} icon={Percent} />
        <StatCard title="Tahmini kapanış" value={projection.closingDay ? displayDate(projection.closingDay) : "—"} icon={CalendarDays} />
      </div>
      <p className="text-sm text-muted-foreground">
        Plan, kalan anapara ve gerçek gün sayısı üzerinden tahmin edilir. Aylık oran 30 güne bölünür. Faize %{taxPercent} BSMV ve %{taxPercent} KKDF eklenir. Ekstreye özgü gecikme faizi ve ücretler bu planda yer almaz.
      </p>
      {bank.paidExternally && <p className="rounded-lg border bg-card p-4 text-sm">
        Bu borç Bankalar ve borçlar bölümünde takip edilir.
        {bank.externalPayoffDay ? ` Planlanan kapatma tarihi ${displayDate(bank.externalPayoffDay)}.` : " Kapatma tarihi henüz belirlenmedi."}
      </p>}
      <BankInstallments
        projection={projection}
        overrides={bank.customPayments}
        pending={isUpdating || isPaying}
        external={bank.paidExternally}
        onChange={bank.paidExternally ? undefined :
          (month, value) => update({ id: bankId, customPayments: { [month]: value } })}
        onPay={(row) => recordInstallment(row.month, row.payment)}
      />
      {!!projection.externalPayments?.length && <section className="rounded-xl border bg-card p-4">
        <h2 className="mb-2 font-semibold">Giderlere yansımayan ödemeler</h2>
        <ul className="divide-y text-sm">
          {projection.externalPayments.map((payment, index) => <li key={index} className={`flex items-center justify-between ${recordRowHeight}`}>
            <span>{displayDate(payment.paidOn)}</span><span>{formatMoney(decimal(payment.amount) * 100)}</span>
          </li>)}
        </ul>
      </section>}
    </Layout>
  );
}
