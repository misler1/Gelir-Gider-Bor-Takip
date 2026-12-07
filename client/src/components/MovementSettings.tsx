import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { movementLabels, type ExpenseRules, type IncomeRules } from "@shared/movement-rules";

export type MovementRules = IncomeRules & ExpenseRules;
export type SalaryOption = { id: number; name: string };

export function MovementSettings({ kind, label, rules, labels, salaries, date, onLabel, onRules }: {
  kind: "income" | "expense";
  label: string;
  rules: MovementRules;
  labels: string[];
  salaries: SalaryOption[];
  date: string;
  onLabel: (value: string) => void;
  onRules: (value: MovementRules) => void;
}) {
  const income = kind === "income";
  const mode = rules.advanceFor !== undefined ? "advance" : rules.salary ? "salary" : "none";
  const options = [...new Set([...movementLabels[kind], ...labels])].sort((a, b) => a.localeCompare(b, "tr"));
  return (
    <div className="space-y-4 border-t pt-4">
      <div className="space-y-2">
        <Label htmlFor="movement-label">Etiket</Label>
        <Input id="movement-label" value={label} maxLength={60} list="movement-labels" placeholder="Etiket seç veya yeni bir etiket yaz"
          onChange={(event) => {
            const value = event.currentTarget.value;
            onLabel(value);
            if (income && mode !== "salary" && value === "Maaş") onRules({ annual: rules.annual, adjustment: rules.adjustment, salary: true });
            if (income && mode !== "advance" && value === "Maaş Avansı") {
              onRules({ advanceFor: salaries.length === 1 ? salaries[0].id : 0 });
            }
          }}
        />
        <datalist id="movement-labels">{options.map((option) => <option key={option} value={option} />)}</datalist>
      </div>
      {income && (
        <div className="space-y-2">
          <Label htmlFor="salary-mode">Maaş ve avans işlemi</Label>
          <select id="salary-mode" value={mode} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            onChange={(event) => {
              switch (event.currentTarget.value) {
                case "advance": onRules({ advanceFor: salaries.length === 1 ? salaries[0].id : 0 }); break;
                case "salary": onRules({ annual: rules.annual, adjustment: rules.adjustment, salary: true }); break;
                default: onRules({ annual: rules.annual, adjustment: rules.adjustment });
              }
            }}
          >
            <option value="none">Yok</option>
            <option value="salary">Maaş</option>
            <option value="advance">Maaş avansı</option>
          </select>
          {mode === "advance" && (
            <>
              <Label htmlFor="advance-for">Avansın bağlı olduğu maaş</Label>
              <select id="advance-for" value={rules.advanceFor} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                onChange={(event) => onRules({ advanceFor: Number(event.currentTarget.value) })}
              >
                <option value={0}>Maaş seçin</option>
                {salaries.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <p className="text-xs text-muted-foreground">
                {salaries.length ? "Avans, sonraki aydan başlayarak maaş planını azaltır. Maaş tahsilatına yalnızca alınan avans yansır." : "Önce maaş kuralıyla bir gelir kaydedin."}
              </p>
            </>
          )}
        </div>
      )}
      {mode !== "advance" && (
        <div className="space-y-2">
          <Label className="flex items-center gap-2">
            <input type="checkbox" checked={!!rules.annual}
              onChange={(event) => onRules({ ...rules, annual: event.currentTarget.checked ? { firstDay: date, rate: "" } : undefined })}
            />
            Yıllık artış uygula
          </Label>
          {rules.annual && (
            <div className="grid gap-2 min-[420px]:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="first-raise">İlk artış tarihi</Label>
                <Input id="first-raise" type="date" value={rules.annual.firstDay} onChange={(event) =>
                  onRules({ ...rules, annual: { firstDay: event.currentTarget.value, rate: rules.annual!.rate } })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="annual-rate">Yıllık oran (%)</Label>
                <Input id="annual-rate" inputMode="decimal" placeholder="10" value={rules.annual.rate} onChange={(event) =>
                  onRules({ ...rules, annual: { firstDay: rules.annual!.firstDay, rate: event.currentTarget.value } })}
                />
              </div>
            </div>
          )}
        </div>
      )}
      {mode !== "advance" && (
        <div className="space-y-2">
          <Label className="flex items-center gap-2">
            <input type="checkbox" checked={!!rules.adjustment}
              onChange={(event) => onRules({ ...rules, adjustment: event.currentTarget.checked
                ? { rate: "", direction: income ? "subtract" : "add" } : undefined })}
            />
            Yüzdelik kesinti veya ek tutar
          </Label>
          {rules.adjustment && (
            <div className="grid gap-2 min-[420px]:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="adjustment-direction">Uygulama şekli</Label>
                <select id="adjustment-direction" value={rules.adjustment.direction}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  onChange={(event) => onRules({ ...rules, adjustment: {
                    rate: rules.adjustment!.rate, direction: event.currentTarget.value === "add" ? "add" : "subtract",
                  } })}>
                  <option value="subtract">Kesinti / indirim</option>
                  <option value="add">Ek tutar</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="adjustment-rate">Oran (%)</Label>
                <Input id="adjustment-rate" inputMode="decimal" value={rules.adjustment.rate} onChange={(event) =>
                  onRules({ ...rules, adjustment: { direction: rules.adjustment!.direction, rate: event.currentTarget.value } })}
                />
              </div>
            </div>
          )}
        </div>
      )}
      {!income && (
        <div className="space-y-2">
          <Label className="flex items-center gap-2">
            <input type="checkbox" checked={!!rules.credit}
              onChange={(event) => onRules({ ...rules, credit: event.currentTarget.checked
                ? { principal: "", from: "", rate: "", tax: "0" } : undefined })}
            />
            Erken kredi ödeme hesabı
          </Label>
          {rules.credit && (
            <>
              <div className="grid gap-3 min-[420px]:grid-cols-2">
                {([
                  ["principal", "Kalan anapara (₺)", "text"],
                  ["from", "Faiz başlangıç tarihi", "date"],
                  ["rate", "Aylık kredi faizi (%)", "text"],
                  ["tax", "Faiz üzerindeki toplam vergi (%)", "text"],
                ] as const).map(([field, text, type]) => (
                  <div key={field} className="space-y-1">
                    <Label htmlFor={`credit-${field}`}>{text}</Label>
                    <Input id={`credit-${field}`} type={type} inputMode={type === "text" ? "decimal" : undefined}
                      value={rules.credit![field]} onChange={(event) =>
                        onRules({ ...rules, credit: { ...rules.credit!, [field]: event.currentTarget.value } })}
                    />
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Anaparayı ve faiz başlangıcını ilk taksit için girin. Kesin tutarı ödemeyi kaydederken girebilirsiniz.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
