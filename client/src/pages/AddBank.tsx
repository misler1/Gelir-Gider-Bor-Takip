import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { useCreateBank, useBanks, useUpdateBank } from "@/hooks/use-banks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, CircleAlert, Loader2, Save } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { BankInstallments } from "@/components/BankInstallments";
import { insertBankSchema } from "@/shared/schema";
import { applyPaymentChanges, debtTypes, istanbulDay, type BankPaymentChanges } from "../../../shared/bank-debt";
import { nextDue, projectBank, updatePlanTerms, validBankPaymentTerms } from "../../../shared/bank-plan";

export default function AddBank() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const searchParams = new URLSearchParams(window.location.search);
  const editId = searchParams.get("edit");

  const { mutate: createBank, isPending: isCreating } = useCreateBank();
  const { mutate: updateBank, isPending: isUpdating } = useUpdateBank();
  const isPending = isCreating || isUpdating;

  const { data: banks } = useBanks();
  const editingBank = banks?.find(b => b.id === Number(editId));

  // Form State
  const [name, setName] = useState("");
  const [debtType, setDebtType] = useState("Credit Card");
  const [totalDebt, setTotalDebt] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [interestType, setInterestType] = useState("Monthly");
  const [minPaymentType, setMinPaymentType] = useState("amount");
  const [minPayment, setMinPayment] = useState("");
  const [paymentDueDay, setPaymentDueDay] = useState("5");
  const [isActive, setIsActive] = useState(true);
  const [paidExternally, setPaidExternally] = useState(false);
  const [externalPayoffDay, setExternalPayoffDay] = useState("");
  const [paymentChanges, setPaymentChanges] = useState<BankPaymentChanges>({});
  const [isEditingPayment, setIsEditingPayment] = useState(false);

  // Load editing data
  useEffect(() => {
    if (editingBank) {
      setName(editingBank.name);
      setDebtType(editingBank.debtType === "Overdraft" ? "KMH" : editingBank.debtType);
      setTotalDebt(editingBank.totalDebt);
      setInterestRate(editingBank.interestRate);
      setInterestType(editingBank.interestType);
      setMinPaymentType(editingBank.minPaymentType || "amount");
      setMinPayment(editingBank.minPaymentAmount);
      setPaymentDueDay(String(editingBank.paymentDueDay ?? 5));
      setIsActive(editingBank.isActive || false);
      setPaidExternally(editingBank.paidExternally);
      setExternalPayoffDay(editingBank.externalPayoffDay ?? "");
    }
  }, [editingBank]);

  const validation = insertBankSchema.safeParse({
    name: name.trim(),
    debtType,
    totalDebt,
    interestRate,
    interestType,
    minPaymentType,
    minPaymentAmount: paidExternally && !minPayment.trim() ? "0" : minPayment,
    paymentDueDay: Number(paymentDueDay),
    isActive,
    paidExternally,
    externalPayoffDay: paidExternally ? externalPayoffDay || null : null,
    customPayments: paymentChanges,
  });
  const payload = validation.success && validBankPaymentTerms(validation.data) ? validation.data : undefined;
  const today = istanbulDay();
  const planInput = payload && (!editId || editingBank) ? {
    totalDebt: payload.totalDebt,
    minPaymentAmount: payload.minPaymentAmount,
    interestRate: payload.interestRate,
    interestType,
    minPaymentType,
    paymentDueDay: Number(paymentDueDay),
    isActive,
    paidExternally: payload.paidExternally,
    externalPayoffDay: payload.externalPayoffDay,
    ...(editingBank ? updatePlanTerms(editingBank, payload, today) : {
      balanceDay: today,
      nextPaymentDay: nextDue(today, Number(paymentDueDay)),
      unpaidCharges: "0",
      paidMonths: [],
      customPayments: applyPaymentChanges({}, paymentChanges),
    }),
  } : undefined;

  const handleSubmit = () => {
    if (!payload || !payload.name || !planInput) {
      toast({ title: "Banka bilgilerini ve tutarları kontrol edin.", variant: "destructive" });
      return;
    }

    if (editId) {
      updateBank({ id: Number(editId), ...payload }, {
        onSuccess: () => {
          toast({ title: "Banka güncellendi" });
          setLocation("/banks");
        },
        onError: () => toast({ title: "Banka güncellenemedi.", variant: "destructive" })
      });
    } else {
      createBank(payload, {
        onSuccess: () => {
          toast({ title: "Banka eklendi" });
          setLocation("/banks");
        },
        onError: () => toast({ title: "Banka bilgilerini ve tutarları kontrol edin.", variant: "destructive" }),
      });
    }
  };

  return (
    <Layout>
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" aria-label="Bankalara dön" onClick={() => setLocation("/banks")}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-bold font-display">{editId ? 'Banka / Borç Düzenle' : 'Banka / Borç Ekle'}</h1>
      </div>

      <div className="max-w-2xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle>Banka Bilgileri</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="name">Banka Adı</Label>
                <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Örn: Garanti BBVA" />
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center gap-1">
                  <Label htmlFor="debt-type">Borç türü</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" className="h-6 w-6" aria-label="Borç türlerini açıkla">
                        <CircleAlert className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-80 text-sm">
                      <dl className="space-y-3">
                        {debtTypes.map((type) => (
                          <div key={type.value}>
                            <dt className="font-semibold">{type.label}</dt>
                            <dd className="text-muted-foreground">{type.description}</dd>
                          </div>
                        ))}
                      </dl>
                    </PopoverContent>
                  </Popover>
                </div>
                <Select value={debtType} onValueChange={setDebtType}>
                  <SelectTrigger id="debt-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {debtTypes.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="debt">Borç anaparası</Label>
                <Input inputMode="decimal" id="debt" value={totalDebt} onChange={e => setTotalDebt(e.target.value)} placeholder="0,00" />
              </div>

              {!paidExternally && <div className="space-y-2">
                <Label htmlFor="minPayment">Varsayılan aylık ödeme</Label>
                <div className="flex gap-2">
                  <Input 
                    inputMode="decimal"
                    id="minPayment" 
                    value={minPayment} 
                    onChange={e => setMinPayment(e.target.value)} 
                    placeholder="0.00" 
                    className="flex-1"
                  />
                  <Select value={minPaymentType} onValueChange={setMinPaymentType}>
                    <SelectTrigger className="w-[100px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="amount">₺</SelectItem>
                      <SelectItem value="percentage">%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>}

              <div className="space-y-2">
                <Label htmlFor="interest">Vergi hariç faiz oranı (%)</Label>
                <Input inputMode="decimal" id="interest" value={interestRate} onChange={e => setInterestRate(e.target.value)} placeholder="Örn. 4,08" />
              </div>

              <div className="space-y-2">
                <Label>Faiz Dönemi</Label>
                <Select value={interestType} onValueChange={setInterestType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Daily">Günlük</SelectItem>
                    <SelectItem value="Monthly">Aylık</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {!paidExternally && <div className="space-y-2">
                <Label htmlFor="dueDay">Ödeme Günü (Ayın Kaçı?)</Label>
                <Input type="number" min="1" max="31" id="dueDay" value={paymentDueDay} onChange={e => setPaymentDueDay(e.target.value)} />
              </div>}

              <div className="flex items-center justify-between pt-6">
                <Label>Aktif Durum</Label>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>
            <div className="space-y-3 border-t pt-5">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="bank-paid-externally">Giderlere Yansımayacak</Label>
                <Switch id="bank-paid-externally" checked={paidExternally} onCheckedChange={setPaidExternally} />
              </div>
              {paidExternally && (
                <div className="space-y-2">
                  <Label htmlFor="external-payoff-day">Kapatma tarihi (isteğe bağlı)</Label>
                  <Input id="external-payoff-day" type="date" value={externalPayoffDay} onChange={(event) => setExternalPayoffDay(event.target.value)} />
                  <p className="text-sm text-muted-foreground">Tarih belli değilse boş bırakabilirsin. Bugünkü borç işleyen faizle güncellenir. Tarih seçersen o günün tahmini kapatma tutarını görürsün.</p>
                </div>
              )}
            </div>

          </CardContent>
        </Card>
      </div>
      {planInput && (
        <BankInstallments
          projection={projectBank(planInput, today)}
          overrides={planInput.customPayments}
          isDraft
          external={paidExternally}
          pending={isPending}
          onEditingChange={setIsEditingPayment}
          onChange={paidExternally ? undefined : (month, value) => setPaymentChanges((changes) => ({ ...changes, [month]: value }))}
        />
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={isPending} onClick={() => setLocation("/banks")}>
          Vazgeç
        </Button>
        <Button type="button" onClick={handleSubmit} disabled={isPending || isEditingPayment || (!!editId && !editingBank)}>
          {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Bankayı kaydet
        </Button>
      </div>
    </Layout>
  );
}
