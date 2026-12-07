export function MovementLabelFilter({ entries, value, onChange }: {
  entries: { label: string | null }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const labels = [...new Set(entries.flatMap((entry) => entry.label ? [entry.label] : []))]
    .sort((a, b) => a.localeCompare(b, "tr"));
  if (!labels.length && !value) return null;
  return (
    <select aria-label="Etikete göre filtrele" value={value} onChange={(event) => onChange(event.currentTarget.value)}
      className="h-9 rounded-md border border-input bg-background px-2 text-sm font-normal"
    >
      <option value="">Tüm etiketler</option>
      {value && !labels.includes(value) && <option value={value}>{value}</option>}
      {labels.map((label) => <option key={label} value={label}>{label}</option>)}
    </select>
  );
}
