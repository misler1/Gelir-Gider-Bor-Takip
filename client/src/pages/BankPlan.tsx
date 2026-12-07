import { Link, useParams } from "wouter";
import { ArrowLeft, CalendarDays, Landmark, Percent } from "lucide-react";
import { Layout } from "@/components/Layout";
import { StatCard } from "@/components/StatCard";
import { BankInstallments } from "@/components/BankInstallments";
import { Button } from "@/components/ui/button";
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
    pay({ id: bankId, kind: "installment", month, amount, requestId: crypto.randomUUID() }, {
      onSuccess: (result) => toast({ title: "Taksit kaydedildi", description: formatMoney(decimal(result.amount) * 100) + " cüzdandan düşüldü." }),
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
      <BankInstallments
        projection={projection}
        overrides={bank.customPayments}
        pending={isUpdating || isPaying}
        onChange={(month, value) => update({ id: bankId, customPayments: { [month]: value } })}
        onPay={(row) => recordInstallment(row.month, row.payment)}
      />
    </Layout>
  );
}
