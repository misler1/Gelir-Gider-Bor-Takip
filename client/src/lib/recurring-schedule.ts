import { addDays, addMonths, addYears, format, isValid, parseISO } from "date-fns";

export type ScheduleFrequency = "weekly" | "monthly" | "yearly";

export const scheduleDateBounds = { min: "0001-01-01", max: "9999-12-31" };

export function isScheduleDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= scheduleDateBounds.min
    && isValid(parseISO(value));
}

export interface ScheduleEntry {
  entryId?: number;
  date: string;
  amount: string;
  settled?: boolean;
  pendingOnly?: boolean;
}

interface PlanSettings {
  start: string;
  end: string;
  amount: string;
  frequency: ScheduleFrequency | null;
}

export function buildSchedule(
  { start, end, amount, frequency }: PlanSettings,
  previous: ScheduleEntry[] = [],
  keepDates = false,
) {
  const protectedRows = previous.filter((item) => item.settled);
  if (!isScheduleDate(start) || !amount
    || (frequency && end && (!isScheduleDate(end) || end < start))) return protectedRows;

  const startDate = parseISO(start);
  const defaultEnd = addMonths(startDate, 24);
  const lastDay = frequency
    ? end || (defaultEnd.getFullYear() > 9999 ? scheduleDateBounds.max : format(defaultEnd, "yyyy-MM-dd"))
    : start;
  const rows = keepDates && frequency
    ? previous.filter((item) => item.settled || (item.date >= start && item.date <= lastDay))
    : [...protectedRows];
  const previousByDate = new Map(previous.map((item) => [item.date, item]));
  const slot = (day: string) => {
    if (frequency === "monthly") return day.slice(0, 7);
    if (frequency === "yearly") return day.slice(0, 4);
    if (frequency === "weekly") return Math.floor((Date.parse(day) - Date.parse(start)) / (7 * 86_400_000));
    return day;
  };
  const filled = new Set(rows.map((item) => slot(item.date)));

  for (let index = 0; index < (frequency ? 100 : 1); index++) {
    const occurrence = frequency === "weekly" ? addDays(startDate, index * 7)
      : frequency === "yearly" ? addYears(startDate, index) : addMonths(startDate, index);
    if (occurrence.getFullYear() > 9999) break;
    const day = format(occurrence, "yyyy-MM-dd");
    if (day > lastDay) break;
    const key = slot(day);
    if (!filled.has(key)) {
      rows.push(previousByDate.get(day) ?? { date: day, amount });
      filled.add(key);
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
