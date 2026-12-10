export const BANK_INTEREST_TAX = 0.15;
export const bankPaymentAmountPattern = /^\d{1,12}(?:[.,]\d{1,2})?$/;

export interface BankPaymentOverride {
  amount: string;
  scope: "month" | "following";
}

export type BankPaymentOverrides = Record<string, string | BankPaymentOverride>;
export type BankPaymentChanges = Record<string, string | BankPaymentOverride | null>;

export function paymentOverride(value: string | BankPaymentOverride): BankPaymentOverride {
  return typeof value === "string" ? { amount: value, scope: "month" } : value;
}

export function applyPaymentChanges(current: BankPaymentOverrides, changes: BankPaymentChanges) {
  const result = { ...current };
  for (const [month, value] of Object.entries(changes)) {
    if (value === null) delete result[month];
    else result[month] = value;
  }
  return result;
}

export const debtTypes = [
  {
    value: "Credit Card",
    label: "Kredi Kartı",
    description: "Kredi kartının faiz işleyen, devreden borcu. Kart ekstresi ve sözleşmedeki faiz oranını kullanın.",
  },
  {
    value: "Loan",
    label: "Kredi",
    description: "Düzenli taksitlerle geri ödenen kredi borcu.",
  },
  {
    value: "KMH",
    label: "Kredili Mevduat Hesabı (KMH)",
    description: "Vadesiz hesabınıza bağlı eksi bakiye limiti. Faiz kullanılan tutara ve gün sayısına göre işler. Ek Hesap ve Avans Hesap da bu ürünün adları olabilir.",
  },
  {
    value: "Flexible Account",
    label: "Esnek Hesap",
    description: "Yapı Kredi’nin kredili mevduat hesabına verdiği isim. Hesaplamada KMH ile aynı kurallar kullanılır.",
  },
];

export function debtTypeLabel(value: string) {
  return debtTypes.find((type) => type.value === (value === "Overdraft" ? "KMH" : value))?.label ?? value;
}

export function decimal(value: string) {
  return Number(value.replace(",", "."));
}

const istanbulDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
});

export function istanbulDay(date: Date = new Date()) {
  return istanbulDate.format(date);
}

export interface BankInstallment {
  day: string;
  month: string;
  startingDebt: number;
  interest: number;
  bsmv: number;
  kkdf: number;
  payment: number;
  remainingDebt: number;
}

export interface BankProjection {
  rows: BankInstallment[];
  currentDebt: number;
  closingDay: string | null;
  hasRemainder: boolean;
  externalPayments?: { amount: string; paidOn: string }[];
}

export interface BankPaymentResult {
  amount: string;
  external?: true;
}
