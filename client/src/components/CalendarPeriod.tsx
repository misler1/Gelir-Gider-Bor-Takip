import { addMonths, format, parseISO } from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { periodLabel, todayKey } from "@/lib/ledger";

const selectClass = "h-9 appearance-none rounded-md border border-input bg-background pl-3 pr-8 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const chevronClass = "pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50";

export function CalendarPeriod({ period, days, onChange }: {
  period: string;
  days: string[];
  onChange: (period: string) => void;
}) {
  const [year, month] = period.split("-");
  const currentYear = Number(todayKey().slice(0, 4));
  const years = [...new Set([
    Number(year),
    ...Array.from({ length: 7 }, (_, index) => currentYear + index),
    ...days.map((day) => Number(day.slice(0, 4))),
  ])].sort((a, b) => a - b);
  const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));

  function moveMonth(offset: -1 | 1) {
    onChange(format(addMonths(parseISO(`${period}-01`), offset), "yyyy-MM"));
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <Button
        type="button"
        aria-label="Önceki ay"
        title="Önceki ay"
        size="icon"
        variant="outline"
        disabled={period === "0001-01"}
        onClick={() => moveMonth(-1)}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <div className="relative">
        <select
          aria-label="Ay"
          className={`${selectClass} w-28 sm:w-32`}
          value={month}
          onChange={(event) => onChange(`${year}-${event.currentTarget.value}`)}
        >
          {months.map((value) => (
            <option key={value} value={value}>
              {periodLabel(`${year}-${value}`).split(" ")[0]}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className={chevronClass} />
      </div>
      <div className="relative">
        <select
          aria-label="Yıl"
          className={`${selectClass} w-20 sm:w-24`}
          value={year}
          onChange={(event) => onChange(`${event.currentTarget.value}-${month}`)}
        >
          {years.map((value) => <option key={value} value={String(value).padStart(4, "0")}>{value}</option>)}
        </select>
        <ChevronDown aria-hidden="true" className={chevronClass} />
      </div>
      <Button
        type="button"
        aria-label="Sonraki ay"
        title="Sonraki ay"
        size="icon"
        variant="outline"
        disabled={period === "9999-12"}
        onClick={() => moveMonth(1)}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
