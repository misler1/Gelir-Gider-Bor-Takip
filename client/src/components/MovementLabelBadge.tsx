import { Badge } from "@/components/ui/badge";

const colors = [
  "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
  "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200",
];

const presets = new Map([
  ["maaş", 0],
  ["maaş avansı", 5],
  ["kira", 1],
  ["kredi", 3],
  ["kredi kartı", 4],
  ["fatura", 2],
  ["abonelik", 5],
]);

export function MovementLabelBadge({ label }: { label?: string | null }) {
  if (!label) return null;
  const key = label.trim().toLocaleLowerCase("tr");
  const fallback = Array.from(key).reduce((hash, character) => (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0, 0);
  const color = colors[presets.get(key) ?? fallback % colors.length];
  return <Badge variant="outline" className={`ml-2 border-transparent ${color}`}>{label}</Badge>;
}
