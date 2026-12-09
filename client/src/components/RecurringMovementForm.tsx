import { Fragment, useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { useDateFilters } from "@/components/DateFilters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableRow } from "@/components/ui/table";
import { Loader2, Save, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { dateKey, displayDate, todayKey } from "@/lib/ledger";
import { buildSchedule, isScheduleDate, scheduleDateBounds, type ScheduleFrequency, type ScheduleEntry } from "@/lib/recurring-schedule";
import { expenseRulesSchema, incomeRulesSchema, plannedMovementAmount } from "@shared/movement-rules";
import { formatMoney, toCents } from "@/lib/ledger";
import { MovementSettings, type MovementRules, type SalaryOption } from "@/components/MovementSettings";
import { CardPurchaseDialog } from "@/components/CardPurchases";
import { creditCardLabel } from "@shared/credit-cards";

export interface SavedMovementPlan {
  name: string;
  amount: string;
  date: Date | string;
  endDate: string | null;
  isRecurring: boolean | null;
  frequency: string | null;
  schedule: ScheduleEntry[];
  label?: string | null;
  rules?: MovementRules | null;
}

interface MovementPlanDraft {
  name: string;
  amount: string;
  date: Date;
  endDate: string | null;
  isRecurring: boolean;
  frequency: ScheduleFrequency | null;
  label: string | null;
  rules: MovementRules | null;
  monthlySchedule: { entryId?: number; pendingOnly?: boolean; month: string; date: string; amount: string }[];
}

export function RecurringMovementForm({ kind, editId, source, isPending, labels, salaries = [], onSave }: {
  kind: "income" | "expense";
  editId: string | null;
  source: SavedMovementPlan | undefined;
  isPending: boolean;
  labels: string[];
  salaries?: SalaryOption[];
  onSave: (draft: MovementPlanDraft) => Promise<unknown>;
}) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const searchParams = new URLSearchParams(window.location.search);
  const entryId = searchParams.get("entry");
  const filters = useDateFilters();
  const income = kind === "income";
  const noun = income ? "gelir" : "gider";
  const title = income ? "Gelir" : "Gider";
  const dashboard = income ? "/income" : "/expenses";

  // Form State
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [rules, setRules] = useState<MovementRules>({});
  const [date, setDate] = useState(() => {
    const today = todayKey();
    const period = filters.period(kind);
    return period === today.slice(0, 7) ? today : `${period}-01`;
  });
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<ScheduleFrequency>("monthly");
  const [endDate, setEndDate] = useState<string>("");
  const [amountEdit, setAmountEdit] = useState<{ index: number; value: string } | null>(null);
  const [cardPurchaseOpen, setCardPurchaseOpen] = useState(false);
  const isCardPurchase = !income && !editId && label.trim().toLocaleLowerCase("tr") === creditCardLabel.toLocaleLowerCase("tr");

  // Generated Schedule State
  const [schedule, setSchedule] = useState<ScheduleEntry[]>([]);

  // Load editing data
  useEffect(() => {
    if (source) {
      setName(source.name);
      setLabel(source.label ?? "");
      setRules(source.rules ?? {});
      setAmount(source.amount);
      setDate(dateKey(source.date));
      setIsRecurring(source.isRecurring || false);
      const savedFrequency = source.frequency;
      setFrequency(savedFrequency === "weekly" || savedFrequency === "yearly" ? savedFrequency : "monthly");
      setEndDate(source.endDate ?? (source.isRecurring
        ? source.schedule.reduce((latest, item) => item.date > latest ? item.date : latest, "") : ""));
      setSchedule(source.schedule);
      setAmountEdit(null);
    }
  }, [source]);

  function refreshSchedule(changes: Partial<{
    start: string; end: string; amount: string; frequency: ScheduleFrequency | null;
  }>, keepDates = false) {
    const plan = { start: date, end: endDate, amount, frequency: isRecurring ? frequency : null, ...changes };
    if (!isScheduleDate(plan.start)
      || (plan.frequency && plan.end && (!isScheduleDate(plan.end) || plan.end < plan.start))) return;

    setSchedule((previous) => {
      const currentIds = new Set(previous.map((item) => item.entryId));
      const currentDays = new Set(previous.map((item) => item.date));
      const sameCadence = !!source && plan.start === dateKey(source.date)
        && plan.frequency === source.frequency;
      const restore = (source?.schedule ?? []).filter((item) =>
        (sameCadence || item.settled) && (item.entryId === undefined || !currentIds.has(item.entryId))
        && !currentDays.has(item.date),
      );
      return buildSchedule(plan, source || keepDates ? [...previous, ...restore] : [], keepDates);
    });
  }

  const selectedIndex = entryId
    ? schedule.findIndex((item) => item.entryId === Number(entryId))
    : editId && schedule.length === 1 ? 0 : -1;
  const selectedEntry = schedule[selectedIndex];
  const entryExists = !entryId || source?.schedule.some((item) => item.entryId === Number(entryId));
  const invalidEnd = !!(isRecurring && endDate && (!isScheduleDate(endDate) || endDate < date));
  const invalidDates = !isScheduleDate(date) || invalidEnd || schedule.some((item) => !isScheduleDate(item.date));

  function applyAmount(scope: "single" | "following") {
    if (!amountEdit) return;
    const { index, value } = amountEdit;
    const selected = schedule[index];
    if (!value.trim() || !Number.isFinite(Number(value)) || !selected || !isScheduleDate(selected.date)) {
      toast({ title: `Geçerli bir ${noun} tutarı gir.`, variant: "destructive" });
      return;
    }
    if (scope === "single") {
      handleScheduleChange(index, "amount", value);
    } else {
      setAmount(value);
      setSchedule((previous) => previous.map((item) =>
        !item.settled && item.date >= selected.date && item.amount !== value
          ? { ...item, amount: value, pendingOnly: true } : item,
      ));
    }
    setAmountEdit(null);
  }

  const handleScheduleChange = (index: number, field: "date" | "amount", value: string) => {
    setSchedule((previous) => previous.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  const changeMainDate = (value: string) => {
    if (selectedEntry) handleScheduleChange(selectedIndex, "date", value);
    else {
      setDate(value);
      refreshSchedule({ start: value });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCardPurchase) {
      setCardPurchaseOpen(true);
      return;
    }
    if (amountEdit) return;
    if (!name.trim() || !amount || invalidDates || !schedule.length || schedule.some((item) => !item.amount) || !entryExists) {
      toast({ title: `${title} tutarını ve plan tarihlerini kontrol et.`, variant: "destructive" });
      return;
    }

    const singleEntry = !isRecurring && schedule.length === 1 ? schedule[0] : undefined;
    let savedRules = rules;
    if (income && rules.advanceFor !== undefined) {
      const advanceFor = rules.advanceFor || (salaries.length === 1 ? salaries[0].id : 0);
      if (!salaries.some((salary) => salary.id === advanceFor)) {
        toast({
          title: salaries.length ? "Avansın bağlı olduğu maaşı seçin." : "Önce Maaş etiketiyle bir gelir kaydedin.",
          variant: "destructive",
        });
        return;
      }
      savedRules = { ...rules, advanceFor };
    }

    const parsing = income ? incomeRulesSchema.safeParse(savedRules) : expenseRulesSchema.safeParse(savedRules);
    if (!parsing.success || (rules.credit && rules.credit.from >= schedule[0].date)) {
      toast({
        title: "Etiket kuralındaki tarih ve tutarları kontrol edin.",
        variant: "destructive",
      });
      return;
    }
    const activeRules = savedRules.annual || savedRules.adjustment || savedRules.salary || savedRules.advanceFor || savedRules.credit;
    const payload: MovementPlanDraft = {
      name,
      label: label.trim() || null,
      rules: activeRules ? parsing.data : null,
      amount: singleEntry?.amount ?? amount,
      date: new Date(singleEntry?.date ?? date),
      endDate: isRecurring && endDate ? endDate : null,
      isRecurring,
      frequency: isRecurring ? frequency : null,
      monthlySchedule: schedule.map(s => ({
        entryId: s.entryId,
        pendingOnly: s.pendingOnly,
        month: s.date.slice(0, 7),
        date: new Date(s.date).toISOString(),
        amount: String(s.amount),
      }))
    };

    try {
      await onSave(payload);
      toast({ title: `${title} ${editId ? "güncellendi" : "kaydedildi"}.` });
      setLocation(dashboard);
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : `${title} kaydedilemedi.`, variant: "destructive" });
    }
  };

  return (
    <Layout>
      <div className="flex items-center gap-4 mb-6">
        <Button variant="ghost" size="icon" aria-label="Listeye dön" onClick={() => setLocation(dashboard)}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-2xl font-bold font-display">{title} {editId ? "düzenle" : "ekle"}</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Configuration */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-border/50 shadow-sm">
            <CardHeader>
              <CardTitle>Ayrıntılar</CardTitle>
            </CardHeader>
            <CardContent>
              <fieldset className="min-w-0 space-y-4" disabled={isPending || amountEdit !== null}>
                <div className="space-y-2">
                  <Label htmlFor="name">{title} adı</Label>
                  <Input
                    id="name"
                    placeholder={income ? "Örn. Seans gelirleri" : "Örn. Kira"}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                {!editId && (
                  <div className="space-y-2">
                    <Label htmlFor="amount">Tutar</Label>
                    <Input id="amount" type="number" placeholder="0.00" value={amount}
                      onChange={(event) => {
                        const value = event.currentTarget.value;
                        setAmount(value);
                        refreshSchedule({ amount: value });
                      }} />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="date">{selectedEntry ? `${title} tarihi` : "Başlangıç tarihi"}</Label>
                  <Input
                    id="date"
                    type="date"
                    {...scheduleDateBounds}
                    aria-invalid={!isScheduleDate(selectedEntry?.date ?? date)}
                    value={selectedEntry?.date ?? date}
                    onChange={(e) => changeMainDate(e.target.value)}
                  />
                  {!editId && date !== todayKey() && (
                    <Button type="button" variant="outline" size="sm" onClick={() => changeMainDate(todayKey())}>
                      Bugünün tarihini kullan
                    </Button>
                  )}
                </div>

                {!isCardPurchase && <div className="flex items-center justify-between py-2 border-t border-border mt-4">
                  <Label htmlFor="recurring" className="cursor-pointer">Tekrarlayan {noun}</Label>
                  <Switch
                    id="recurring"
                    checked={isRecurring}
                    disabled={rules.advanceFor !== undefined}
                    onCheckedChange={(checked) => {
                      setIsRecurring(checked);
                      refreshSchedule({ frequency: checked ? frequency : null }, checked);
                    }}
                  />
                </div>}

                {!isCardPurchase && isRecurring && (
                  <div className="space-y-2 animate-in slide-in-from-top-2 fade-in">
                    <Label>Tekrar sıklığı</Label>
                    <Select value={frequency} onValueChange={(value: ScheduleFrequency) => {
                      setFrequency(value);
                      refreshSchedule({ frequency: value });
                    }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="weekly">Haftalık</SelectItem>
                        <SelectItem value="monthly">Aylık</SelectItem>
                        <SelectItem value="yearly">Yıllık</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {!isCardPurchase && isRecurring && (
                  <div className="space-y-2 animate-in slide-in-from-top-2 fade-in">
                    {selectedEntry && (
                      <div className="space-y-2">
                        <Label htmlFor="seriesDate">Plan başlangıcı</Label>
                        <Input id="seriesDate" type="date" {...scheduleDateBounds}
                          aria-invalid={!isScheduleDate(date)} value={date} onChange={(event) => {
                          const start = event.currentTarget.value;
                          setDate(start);
                          refreshSchedule({ start });
                        }} />
                      </div>
                    )}
                    <Label htmlFor="endDate">Plan bitiş tarihi (dahil)</Label>
                    <Input
                      id="endDate"
                      type="date"
                      {...scheduleDateBounds}
                      aria-invalid={invalidEnd}
                      value={endDate}
                      onChange={(event) => {
                        const end = event.currentTarget.value;
                        setEndDate(end);
                        refreshSchedule({ end }, true);
                      }}
                    />
                  </div>
                )}

                <MovementSettings kind={kind} label={label} rules={rules} labels={labels} salaries={salaries}
                  date={date} onLabel={setLabel} onRules={(value) => {
                    setRules(value);
                    if (value.advanceFor !== undefined && isRecurring) {
                      setIsRecurring(false);
                      refreshSchedule({ frequency: null });
                    }
                  }}
                />

                {invalidDates && (
                  <p className="text-sm text-destructive" role="status">Geçerli bir tarih gir. Plan bitişi başlangıçtan önce olamaz.</p>
                )}

              </fieldset>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={isPending} onClick={() => setLocation(dashboard)}>
                  Vazgeç
                </Button>
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isPending || amountEdit !== null || (!!editId && !source) || !entryExists}
                  className={`flex-1 text-white ${income ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"}`}
                >
                  {isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                  {isCardPurchase ? "Kart harcaması ekle" : income ? "Geliri kaydet" : "Gideri kaydet"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Schedule Preview */}
        <div className="lg:col-span-2">
          <Card className="border-border/50 shadow-sm h-full">
            <CardHeader>
              <CardTitle>{isCardPurchase ? "Kart ekstresi" : `${title} takvimi`}</CardTitle>
            </CardHeader>
            <CardContent>
              {isCardPurchase ? (
                <p className="text-sm text-muted-foreground">Kartını seçtiğinde harcamanın hangi ekstreye ekleneceğini göreceksin.</p>
              ) : schedule.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground border-2 border-dashed border-border/50 rounded-xl">
                  Takvimi oluşturmak için tarih ve tutar gir.
                </div>
              ) : (
                <div className="border rounded-xl max-h-[600px] overflow-auto custom-scrollbar">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">#</th>
                        <th className="px-4 py-3 text-left font-medium text-muted-foreground">Tarih</th>
                        <th className="px-4 py-3 text-right font-medium text-muted-foreground">Tutar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {schedule.map((entry, idx) => (
                        <Fragment key={idx}>
                          <TableRow record>
                            <td className="px-4 text-muted-foreground w-12">{idx + 1}</td>
                            <td className="px-4">
                              <Input
                                type="date"
                                {...scheduleDateBounds}
                                aria-invalid={!isScheduleDate(entry.date)}
                                value={entry.date}
                                disabled={isPending || amountEdit !== null}
                                onChange={(e) => handleScheduleChange(idx, "date", e.target.value)}
                                className="h-8 w-full bg-transparent border-transparent hover:border-input focus:border-input transition-all"
                              />
                            </td>
                            <td className="px-4">
                              <Input
                                aria-label={isScheduleDate(entry.date) ? `${displayDate(entry.date)} tutarı` : "Tutar"}
                                type="number"
                                disabled={isPending || (amountEdit !== null && amountEdit.index !== idx)}
                                value={amountEdit?.index === idx ? amountEdit.value : entry.amount}
                                onChange={(event) => {
                                  const value = event.currentTarget.value;
                                  if (isRecurring) setAmountEdit(value === entry.amount ? null : { index: idx, value });
                                  else handleScheduleChange(idx, "amount", value);
                                }}
                                className="h-8 w-full text-right bg-transparent border-transparent hover:border-input focus:border-input transition-all font-mono"
                              />
                              {!entry.settled && (rules.annual || rules.adjustment) && isScheduleDate(entry.date) && (
                                <p className="text-right text-xs leading-tight text-muted-foreground">
                                  Kuralla {formatMoney(toCents(plannedMovementAmount(entry.amount, entry.date, rules)))}
                                </p>
                              )}
                            </td>
                          </TableRow>
                          {amountEdit?.index === idx && (
                            <TableRow className="bg-muted/30">
                              <td colSpan={3} className="px-4 py-2">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <Button type="button" variant="outline" size="sm" onClick={() => applyAmount("single")}>
                                    {frequency === "monthly" ? "Sadece bu ay" : "Sadece bu kayıt"}
                                  </Button>
                                  <Button type="button" variant="outline" size="sm" onClick={() => applyAmount("following")}>
                                    {frequency === "monthly" ? "Bu ay ve sonrası" : "Bu ve sonraki kayıtlar"}
                                  </Button>
                                  <Button type="button" variant="ghost" size="sm" onClick={() => setAmountEdit(null)}>
                                    Vazgeç
                                  </Button>
                                </div>
                              </td>
                            </TableRow>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      {cardPurchaseOpen && <CardPurchaseDialog initial={{ name, amount, day: date }}
        onClose={() => setCardPurchaseOpen(false)} onSaved={() => setLocation(dashboard)} />}
    </Layout>
  );
}
