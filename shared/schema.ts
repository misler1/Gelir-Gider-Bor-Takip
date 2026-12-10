
import { pgTable, text, serial, integer, bigint, boolean, timestamp, jsonb, date, index, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { bankPaymentAmountPattern, type BankPaymentOverrides } from "./bank-debt";
import { incomeRulesSchema, expenseRulesSchema, type IncomeRules, type ExpenseRules } from "./movement-rules";

export const scenarioInput = z.object({
  name: z.string().trim().min(1).max(120),
  start: z.enum(["copy", "empty"]),
});

export const appAccess = pgTable("app_access", {
  id: serial("id").primaryKey(),
  email: text("email").unique(),
  passwordHash: text("password_hash").notNull(),
  pinHash: text("pin_hash").notNull(),
  passwordFailures: integer("password_failures").notNull().default(0),
  passwordWindow: timestamp("password_window", { withTimezone: true }),
  pinFailures: integer("pin_failures").notNull().default(0),
  pinWindow: timestamp("pin_window", { withTimezone: true }),
});

const ownerColumn = () => integer("owner_id").references(() => appAccess.id);

export const appSessions = pgTable("app_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  ownerId: ownerColumn().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  scenariosUntil: timestamp("scenarios_until", { withTimezone: true }),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  ownerId: ownerColumn().primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const scenarios = pgTable("scenarios", {
  id: serial("id").primaryKey(),
  ownerId: ownerColumn(),
  name: text("name").notNull(),
  start: text("start").$type<z.infer<typeof scenarioInput>["start"]>().notNull(),
}, (table) => [uniqueIndex("scenarios_owner_name_unique").on(table.ownerId, table.name)]);

const scenarioColumn = () => integer("scenario_id").references(() => scenarios.id);

export const creditCards = pgTable("credit_cards", {
  id: serial("id").primaryKey(),
  ownerId: ownerColumn().notNull(),
  scenarioId: scenarioColumn(),
  name: text("name").notNull(),
  bank: text("bank").notNull(),
  lastFour: text("last_four"),
  limit: bigint("card_limit", { mode: "number" }),
  closingDay: integer("closing_day").notNull(),
  dueDay: integer("due_day").notNull(),
  interestRate: text("interest_rate"),
  lateRate: text("late_rate"),
}, (table) => [index("credit_cards_scope_idx").on(table.ownerId, table.scenarioId)]);

export const cardActivity = pgTable("card_activity", {
  id: serial("id").primaryKey(),
  cardId: integer("card_id").notNull().references(() => creditCards.id),
  kind: text("kind").$type<"purchase" | "payment">().notNull(),
  name: text("name").notNull(),
  category: text("category").notNull().default(""),
  cents: bigint("cents", { mode: "number" }).notNull(),
  day: date("day").notNull(),
  closesOn: date("closes_on").notNull(),
  dueOn: date("due_on").notNull(),
  requestId: text("request_id"),
}, (table) => [
  index("card_activity_card_idx").on(table.cardId, table.closesOn),
  uniqueIndex("card_activity_request_idx").on(table.cardId, table.requestId),
]);

// === INCOME MODULE ===
export const incomes = pgTable("incomes", {
  id: serial("id").primaryKey(),
  scenarioId: scenarioColumn(),
  ownerId: ownerColumn(),
  name: text("name").notNull(),
  baseAmount: text("base_amount").notNull(),
  label: text("label"),
  rules: jsonb("rules").$type<IncomeRules>(),
  baseDate: timestamp("base_date").notNull(),
  endDate: date("end_date"),
  isRecurring: boolean("is_recurring").default(false),
  frequency: text("frequency"),
  monthlySchedule: jsonb("monthly_schedule").$type<{
    month: string;
    amount: string;
    date: string;
    approved: boolean;
  }[]>().notNull().default([]),
}, (table) => [index("incomes_scenario_idx").on(table.scenarioId), index("incomes_owner_idx").on(table.ownerId)]);

// Income entries are derived from the schedule in the frontend
// We can keep these for legacy or specifically for "Approved" state
export const incomeEntries = pgTable("income_entries", {
  id: serial("id").primaryKey(),
  scenarioId: scenarioColumn(),
  ownerId: ownerColumn(),
  incomeId: integer("income_id").references(() => incomes.id, { onDelete: 'cascade' }),
  date: timestamp("date").notNull(),
  amount: text("amount").notNull(),
  isReceived: boolean("is_received").default(false),
  settledAt: timestamp("settled_at"),
  settledAmount: text("settled_amount"),
  advanceDeduction: text("advance_deduction"),
}, (table) => [index("income_entries_scenario_idx").on(table.scenarioId), index("income_entries_owner_idx").on(table.ownerId)]);

// === EXPENSE MODULE ===
export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  scenarioId: scenarioColumn(),
  ownerId: ownerColumn(),
  name: text("name").notNull(),
  amount: text("amount").notNull(),
  label: text("label"),
  rules: jsonb("rules").$type<ExpenseRules>(),
  date: timestamp("date").notNull(),
  endDate: date("end_date"),
  isRecurring: boolean("is_recurring").default(false),
  frequency: text("frequency"),
  monthlySchedule: jsonb("monthly_schedule").$type<{
    month: string;
    amount: string;
    date: string;
    paid: boolean;
  }[]>().notNull().default([]),
}, (table) => [index("expenses_scenario_idx").on(table.scenarioId), index("expenses_owner_idx").on(table.ownerId)]);

export const expenseEntries = pgTable("expense_entries", {
  id: serial("id").primaryKey(),
  scenarioId: scenarioColumn(),
  ownerId: ownerColumn(),
  expenseId: integer("expense_id").references(() => expenses.id, { onDelete: 'cascade' }),
  date: timestamp("date").notNull(),
  amount: text("amount").notNull(),
  isPaid: boolean("is_paid").default(false),
  settledAt: timestamp("settled_at"),
  settledAmount: text("settled_amount"),
  bankId: integer("bank_id"),
  bankPaymentKey: text("bank_payment_key"),
}, (table) => [
  uniqueIndex("expense_entries_bank_payment_key_unique").on(table.bankPaymentKey),
  index("expense_entries_scenario_idx").on(table.scenarioId),
  index("expense_entries_owner_idx").on(table.ownerId),
]);

// === BANKS & DEBTS MODULE ===
export const banks = pgTable("banks", {
  id: serial("id").primaryKey(),
  scenarioId: scenarioColumn(),
  ownerId: ownerColumn(),
  name: text("name").notNull(),
  debtType: text("debt_type").notNull(),
  totalDebt: text("total_debt").notNull(),
  interestRate: text("interest_rate").notNull(),
  interestType: text("interest_type").notNull(),
  minPaymentType: text("min_payment_type").notNull().default("amount"), // "amount" or "percentage"
  minPaymentAmount: text("min_payment_amount").notNull(),
  paymentDueDay: integer("payment_due_day").default(5),
  isActive: boolean("is_active").default(true),
  paidExternally: boolean("paid_externally").notNull().default(false),
  externalPayoffDay: date("external_payoff_day"),
  balanceDay: date("balance_day"),
  nextPaymentDay: date("next_payment_day"),
  unpaidCharges: text("unpaid_charges").notNull().default("0"),
  paidMonths: jsonb("paid_months").$type<string[]>().notNull().default([]),
  customPayments: jsonb("custom_payments").$type<BankPaymentOverrides>().notNull().default({}),
  paymentPlan: jsonb("payment_plan").$type<{
    month: string;
    startingDebt: string;
    interest: string;
    payment: string;
    remainingDebt: string;
  }[]>().notNull().default([]),
}, (table) => [index("banks_scenario_idx").on(table.scenarioId), index("banks_owner_idx").on(table.ownerId)]);

export const externalBankPayments = pgTable("external_bank_payments", {
  bankId: integer("bank_id").notNull().references(() => banks.id, { onDelete: "cascade" }),
  requestId: text("request_id").notNull(),
  amount: text("amount").notNull(),
  paidOn: date("paid_on").notNull(),
}, (table) => [uniqueIndex("external_bank_payments_request_idx").on(table.bankId, table.requestId)]);

// === SCHEMAS ===
const movementLabel = z.string().trim().min(1).max(60).nullable().optional();
export const insertIncomeSchema = createInsertSchema(incomes).omit({ id: true, scenarioId: true, ownerId: true })
  .extend({ label: movementLabel, rules: incomeRulesSchema.nullable().optional() });
export const insertIncomeEntrySchema = createInsertSchema(incomeEntries)
  .omit({ id: true, scenarioId: true, ownerId: true, settledAt: true, settledAmount: true, advanceDeduction: true });
export const insertExpenseSchema = createInsertSchema(expenses).omit({ id: true, scenarioId: true, ownerId: true })
  .extend({ label: movementLabel, rules: expenseRulesSchema.nullable().optional() });
export const insertExpenseEntrySchema = createInsertSchema(expenseEntries)
  .omit({ id: true, scenarioId: true, ownerId: true, settledAt: true, settledAmount: true, bankId: true, bankPaymentKey: true })
  .extend({ actualPayment: z.string().trim().regex(bankPaymentAmountPattern).optional() });
export const insertBankSchema = createInsertSchema(banks).omit({
  id: true, scenarioId: true, ownerId: true, balanceDay: true, nextPaymentDay: true, unpaidCharges: true, paidMonths: true, paymentPlan: true,
}).extend({
  totalDebt: z.string().trim().regex(/^\d{1,10}(?:[.,]\d{1,2})?$/),
  interestRate: z.string().trim().regex(/^\d{1,3}(?:[.,]\d{1,8})?$/),
  minPaymentAmount: z.string().trim().regex(bankPaymentAmountPattern),
  externalPayoffDay: z.string().date().nullable().optional(),
  paymentDueDay: z.number().int().min(1).max(31).optional(),
  customPayments: z.record(
    z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    z.union([
      z.string().trim().regex(bankPaymentAmountPattern),
      z.object({ amount: z.string().trim().regex(bankPaymentAmountPattern), scope: z.enum(["month", "following"]) }),
      z.null(),
    ]),
  ).optional(),
});

// === TYPES ===
export type Income = typeof incomes.$inferSelect;
export type IncomeEntry = typeof incomeEntries.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type ExpenseEntry = typeof expenseEntries.$inferSelect;
export type Bank = typeof banks.$inferSelect;

export type CreateIncomeRequest = z.infer<typeof insertIncomeSchema>;
export type UpdateIncomeEntryRequest = Partial<z.infer<typeof insertIncomeEntrySchema>>;
export type CreateExpenseRequest = z.infer<typeof insertExpenseSchema>;
export type UpdateExpenseEntryRequest = Partial<z.infer<typeof insertExpenseEntrySchema>>;
export type CreateBankRequest = z.infer<typeof insertBankSchema>;
