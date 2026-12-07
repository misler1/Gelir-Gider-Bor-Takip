
import { db } from "./db";
import { 
  incomes, incomeEntries, expenses, expenseEntries, banks,
  type Income, type IncomeEntry, type Expense, type ExpenseEntry, type Bank,
  type CreateBankRequest, type CreateIncomeRequest, type UpdateIncomeEntryRequest, type UpdateExpenseEntryRequest,
} from "@shared/schema";
import type { BankPaymentRequest } from "@shared/routes";
import { applyPaymentChanges, debtTypeLabel, istanbulDay } from "@shared/bank-debt";
import { expenseAmounts, incomeAmounts } from "@shared/movement-rules";
import { and, eq, exists, inArray, isNull, sql, type Column } from "drizzle-orm";
import { amount, cents, dueDay, interestCharges, nextDue, projectBank, updatePlanTerms } from "@shared/bank-plan";

export class BankPaymentError extends Error {}
export class ScheduleConflict extends Error {}
type LedgerTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ScheduleItem = { date: string; amount: string; entryId?: number; pendingOnly?: boolean };

function reconcileSchedule<T extends ScheduleItem>(
  schedule: T[],
  current: { id: number; date: Date; amount: string }[],
) {
  const byId = new Map(current.map((entry) => [entry.id, entry]));
  const reservedIds = new Set(schedule.map((entry) => entry.entryId));
  const byDay = new Map<string, typeof current>();
  for (const entry of current) {
    if (reservedIds.has(entry.id)) continue;
    const day = entry.date.toISOString().slice(0, 10);
    const entries = byDay.get(day) ?? [];
    entries.push(entry);
    byDay.set(day, entries);
  }

  const inserted: T[] = [];
  const updated: typeof current = [];
  for (const entry of schedule) {
    const date = new Date(entry.date);
    const existing = entry.entryId === undefined
      ? byDay.get(date.toISOString().slice(0, 10))?.shift()
      : byId.get(entry.entryId);
    if (!existing) {
      inserted.push(entry);
      continue;
    }
    byId.delete(existing.id);
    if (existing.amount !== entry.amount || existing.date.getTime() !== date.getTime()) {
      updated.push({ id: existing.id, date, amount: entry.amount });
    }
  }
  return { inserted, updated, removed: [...byId.keys()] };
}

function withoutScheduleMetadata<T extends ScheduleItem>({ entryId: _entryId, pendingOnly: _pendingOnly, ...item }: T) {
  return item;
}

function hasSettledConflict(schedule: ScheduleItem[], changes: ReturnType<typeof reconcileSchedule>, settledIds: number[]) {
  const settled = new Set(settledIds);
  if (changes.removed.some((id) => settled.has(id))) return true;
  const pendingOnly = new Set(schedule.filter((entry) => entry.pendingOnly).map((entry) => entry.entryId));
  return changes.updated.some(({ id }) => settled.has(id) && pendingOnly.has(id));
}

export interface IStorage {
  // Income
  getIncomes(): Promise<Income[]>;
  getIncome(id: number): Promise<Income | undefined>;
  createIncome(income: any): Promise<Income>;
  updateIncome(id: number, updates: any): Promise<Income | undefined>;
  deleteIncome(id: number): Promise<void>;

  // Expense
  getExpenses(): Promise<Expense[]>;
  getExpense(id: number): Promise<Expense | undefined>;
  createExpense(expense: any): Promise<Expense>;
  updateExpense(id: number, updates: any): Promise<Expense | undefined>;
  deleteExpense(id: number): Promise<void>;

  // Banks
  getBanks(): Promise<Bank[]>;
  getBank(id: number): Promise<Bank | undefined>;
  createBank(bank: any): Promise<Bank>;
  updateBank(id: number, updates: Partial<CreateBankRequest>): Promise<Bank | undefined>;
  deleteBank(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  constructor(private readonly scenarioId: number | null = null) {}

  private inScope(column: Column) {
    return this.scenarioId === null ? isNull(column) : eq(column, this.scenarioId);
  }

  private lockIncomeRules(tx: LedgerTransaction) {
    // Serialize income changes that can alter another row's available advance.
    return tx.execute(sql`select pg_advisory_xact_lock(401518, ${this.scenarioId ?? 0})`);
  }

  private async validateIncomeRules(tx: LedgerTransaction, data: Partial<CreateIncomeRequest>, current?: Income) {
    const rules = data.rules === undefined ? current?.rules : data.rules;
    if (rules?.advanceFor !== undefined) {
      if ((data.isRecurring ?? current?.isRecurring) || (data.monthlySchedule?.length ?? current?.monthlySchedule.length ?? 0) > 1) {
        throw new ScheduleConflict("Maaş avansı tek seferlik bir gelir olmalı.");
      }
      const [target] = await tx.select({ rules: incomes.rules }).from(incomes).where(and(
        eq(incomes.id, rules.advanceFor), this.inScope(incomes.scenarioId),
      ));
      if (!target?.rules?.salary || current?.id === rules.advanceFor) {
        throw new ScheduleConflict("Bu çalışma alanından bir maaş kaydı seçin.");
      }
    }
    if (current?.rules?.salary && !rules?.salary) await this.ensureNoLinkedAdvances(tx, current.id);
  }

  private async ensureNoLinkedAdvances(tx: LedgerTransaction, id: number) {
    const [linked] = await tx.select({ id: incomes.id }).from(incomes).where(and(
      this.inScope(incomes.scenarioId), sql`${incomes.rules} ->> 'advanceFor' = ${String(id)}`,
    )).limit(1);
    if (linked) throw new ScheduleConflict("Bu maaşa bağlı avans kayıtları var. Önce avansların maaş bağlantısını değiştirin.");
  }

  // === INCOME ===
  async getIncomes(): Promise<Income[]> {
    return await db.select().from(incomes).where(this.inScope(incomes.scenarioId));
  }

  async getIncome(id: number): Promise<Income | undefined> {
    const [income] = await db.select().from(incomes).where(and(eq(incomes.id, id), this.inScope(incomes.scenarioId)));
    return income;
  }

  async createIncome(data: any): Promise<Income> {
    return await db.transaction(async (tx) => {
      await this.lockIncomeRules(tx);
      await this.validateIncomeRules(tx, data);
      const [newIncome] = await tx.insert(incomes).values({
        ...data,
        scenarioId: this.scenarioId,
        baseDate: new Date(data.baseDate),
        monthlySchedule: data.monthlySchedule || []
      }).returning();

      // Create entries for each month in the schedule to satisfy useIncomeEntries
      if (data.monthlySchedule && data.monthlySchedule.length > 0) {
        await tx.insert(incomeEntries).values(
          data.monthlySchedule.map((entry: any) => ({
            incomeId: newIncome.id,
            scenarioId: this.scenarioId,
            date: new Date(entry.date),
            amount: entry.amount,
            isReceived: entry.approved || false,
            settledAt: entry.approved ? new Date() : null,
          }))
        );
      }

      return newIncome;
    });
  }

  async updateIncome(id: number, updates: any): Promise<Income | undefined> {
    return await db.transaction(async (tx) => {
      await this.lockIncomeRules(tx);
      const [existing] = await tx.select().from(incomes)
        .where(and(eq(incomes.id, id), this.inScope(incomes.scenarioId)));
      if (!existing) return;
      await this.validateIncomeRules(tx, updates, existing);
      const schedule = updates.monthlySchedule as (Income["monthlySchedule"][number] & ScheduleItem)[] | undefined;
      const [updated] = await tx.update(incomes)
        .set({
          ...updates,
          baseDate: updates.baseDate ? new Date(updates.baseDate) : undefined,
          monthlySchedule: schedule?.map(withoutScheduleMetadata),
        })
        .where(and(eq(incomes.id, id), this.inScope(incomes.scenarioId)))
        .returning();
      if (!updated) return;

      if (schedule) {
        const current = await tx.select().from(incomeEntries)
          .where(and(eq(incomeEntries.incomeId, id), this.inScope(incomeEntries.scenarioId)))
          .orderBy(incomeEntries.id).for("update");
        const changes = reconcileSchedule(schedule, current);
        if (hasSettledConflict(schedule, changes, current.filter((entry) => entry.isReceived).map((entry) => entry.id))
          || changes.updated.some(({ id }) => current.some((entry) => entry.id === id && entry.settledAmount !== null))) {
          throw new ScheduleConflict("Tahsil edilmiş bir gelir satırı var. Kaydı yeniden açıp planı güncelle.");
        }
        for (const { id: entryId, ...values } of changes.updated) {
          await tx.update(incomeEntries).set(values).where(eq(incomeEntries.id, entryId));
        }
        if (changes.removed.length) {
          await tx.delete(incomeEntries).where(inArray(incomeEntries.id, changes.removed));
        }
        if (changes.inserted.length) {
          await tx.insert(incomeEntries).values(changes.inserted.map((entry) => ({
            incomeId: id, scenarioId: this.scenarioId, date: new Date(entry.date), amount: entry.amount,
            isReceived: entry.approved ?? false,
            settledAt: entry.approved ? new Date() : null,
          })));
        }
      }

      return updated;
    });
  }

  async deleteIncome(id: number): Promise<void> {
    await db.transaction(async (tx) => {
      await this.lockIncomeRules(tx);
      await this.ensureNoLinkedAdvances(tx, id);
      await tx.delete(incomes).where(and(eq(incomes.id, id), this.inScope(incomes.scenarioId)));
    });
  }

  private async getIncomeRows(executor: Pick<typeof db, "select">) {
    return await executor.select({
      id: incomeEntries.id,
      scenarioId: incomeEntries.scenarioId,
      incomeId: incomeEntries.incomeId,
      date: incomeEntries.date,
      amount: incomeEntries.amount,
      isReceived: incomeEntries.isReceived,
      settledAt: incomeEntries.settledAt,
      settledAmount: incomeEntries.settledAmount,
      advanceDeduction: incomeEntries.advanceDeduction,
      incomeName: incomes.name,
      label: incomes.label,
      rules: incomes.rules,
    })
    .from(incomeEntries)
    .innerJoin(incomes, eq(incomeEntries.incomeId, incomes.id))
    .where(and(this.inScope(incomeEntries.scenarioId), this.inScope(incomes.scenarioId)))
    .orderBy(incomeEntries.date);
  }

  async getIncomeEntries() {
    return incomeAmounts(await this.getIncomeRows(db));
  }

  async updateIncomeEntry(id: number, updates: UpdateIncomeEntryRequest): Promise<IncomeEntry | undefined> {
    return db.transaction(async (tx) => {
      await this.lockIncomeRules(tx);
      const rows = await this.getIncomeRows(tx);
      const row = rows.find((item) => item.id === id);
      const parent = updates.incomeId == null ? undefined : exists(tx.select({ id: incomes.id }).from(incomes)
        .where(and(eq(incomes.id, updates.incomeId), this.inScope(incomes.scenarioId))));
      if (row?.rules && (updates.amount !== undefined || updates.date !== undefined || updates.incomeId !== undefined)) {
        throw new ScheduleConflict("Kurallı gelirin tutarını veya tarihini gelir planından düzenleyin.");
      }
      const settled = updates.isReceived && row && !row.isReceived && row.rules
        ? incomeAmounts(rows, false).find((item) => item.id === id) : undefined;
      const [updated] = await tx.update(incomeEntries).set({
        ...updates,
        settledAmount: updates.isReceived === false ? null : settled?.amount,
        advanceDeduction: updates.isReceived === false ? null : settled?.advanceDeduction,
        settledAt: updates.isReceived === undefined ? undefined : updates.isReceived
          ? sql`coalesce(${incomeEntries.settledAt}, now() at time zone 'UTC')` : null,
      }).where(and(eq(incomeEntries.id, id), this.inScope(incomeEntries.scenarioId), parent)).returning();
      return updated;
    });
  }

  // === EXPENSE ===
  async getExpenses(): Promise<Expense[]> {
    return await db.select().from(expenses).where(this.inScope(expenses.scenarioId));
  }

  async getExpense(id: number): Promise<Expense | undefined> {
    const [expense] = await db.select().from(expenses).where(and(eq(expenses.id, id), this.inScope(expenses.scenarioId)));
    return expense;
  }

  async createExpense(data: any): Promise<Expense> {
    return await db.transaction(async (tx) => {
      const [newExpense] = await tx.insert(expenses).values({
        ...data,
        scenarioId: this.scenarioId,
        date: new Date(data.date),
        monthlySchedule: data.monthlySchedule || []
      }).returning();

      if (data.monthlySchedule && data.monthlySchedule.length > 0) {
        await tx.insert(expenseEntries).values(
          data.monthlySchedule.map((entry: any) => ({
            expenseId: newExpense.id,
            scenarioId: this.scenarioId,
            date: new Date(entry.date),
            amount: entry.amount,
            isPaid: entry.paid || false,
            settledAt: entry.paid ? new Date() : null,
          }))
        );
      }

      return newExpense;
    });
  }

  async updateExpense(id: number, updates: any): Promise<Expense | undefined> {
    return await db.transaction(async (tx) => {
      const [bankPayment] = await tx.select({ id: expenseEntries.id }).from(expenseEntries)
        .where(and(eq(expenseEntries.expenseId, id), this.inScope(expenseEntries.scenarioId),
          sql`${expenseEntries.bankId} is not null`)).limit(1);
      if (bankPayment) throw new BankPaymentError("Kaydedilmiş banka ödemesi değiştirilemez.");
      const schedule = updates.monthlySchedule as (Expense["monthlySchedule"][number] & ScheduleItem)[] | undefined;
      const [updated] = await tx.update(expenses)
        .set({
          ...updates,
          date: updates.date ? new Date(updates.date) : undefined,
          monthlySchedule: schedule?.map(withoutScheduleMetadata),
        })
        .where(and(eq(expenses.id, id), this.inScope(expenses.scenarioId)))
        .returning();
      if (!updated) return;

      if (schedule) {
        const current = await tx.select().from(expenseEntries)
          .where(and(eq(expenseEntries.expenseId, id), this.inScope(expenseEntries.scenarioId)))
          .orderBy(expenseEntries.id).for("update");
        const changes = reconcileSchedule(schedule, current);
        if (hasSettledConflict(schedule, changes, current.filter((entry) => entry.isPaid).map((entry) => entry.id))
          || changes.updated.some(({ id }) => current.some((entry) => entry.id === id && entry.settledAmount !== null))) {
          throw new ScheduleConflict("Ödenmiş bir gider satırı var. Kaydı yeniden açıp planı güncelle.");
        }
        for (const { id: entryId, ...values } of changes.updated) {
          await tx.update(expenseEntries).set(values).where(eq(expenseEntries.id, entryId));
        }
        if (changes.removed.length) {
          await tx.delete(expenseEntries).where(inArray(expenseEntries.id, changes.removed));
        }
        if (changes.inserted.length) {
          await tx.insert(expenseEntries).values(changes.inserted.map((entry) => ({
            expenseId: id, scenarioId: this.scenarioId, date: new Date(entry.date), amount: entry.amount,
            isPaid: entry.paid ?? false,
            settledAt: entry.paid ? new Date() : null,
          })));
        }
      }

      return updated;
    });
  }

  async deleteExpense(id: number): Promise<void> {
    const [deleted] = await db.delete(expenses).where(and(eq(expenses.id, id), this.inScope(expenses.scenarioId), sql`not exists (
      select 1 from ${expenseEntries}
      where ${expenseEntries.expenseId} = ${expenses.id} and ${expenseEntries.bankId} is not null
    )`)).returning({ id: expenses.id });
    if (deleted) return;
    const [bankPayment] = await db.select({ id: expenseEntries.id }).from(expenseEntries)
      .where(and(eq(expenseEntries.expenseId, id), this.inScope(expenseEntries.scenarioId),
        sql`${expenseEntries.bankId} is not null`)).limit(1);
    if (bankPayment) throw new BankPaymentError("Kaydedilmiş banka ödemesi silinemez.");
  }

  private async getExpenseRows(executor: Pick<typeof db, "select">, expenseId?: number) {
    return executor.select({
        id: expenseEntries.id,
        scenarioId: expenseEntries.scenarioId,
        expenseId: expenseEntries.expenseId,
        date: expenseEntries.date,
        amount: expenseEntries.amount,
        isPaid: expenseEntries.isPaid,
        settledAt: expenseEntries.settledAt,
        settledAmount: expenseEntries.settledAmount,
        bankId: expenseEntries.bankId,
        expenseName: expenses.name,
        label: expenses.label,
        rules: expenses.rules,
      }).from(expenseEntries).innerJoin(expenses, eq(expenseEntries.expenseId, expenses.id))
        .where(and(this.inScope(expenseEntries.scenarioId), this.inScope(expenses.scenarioId),
          expenseId === undefined ? undefined : eq(expenses.id, expenseId)));
  }

  async getExpenseEntries() {
    return db.transaction(async (tx) => {
      const day = istanbulDay();
      const entries = expenseAmounts(await this.getExpenseRows(tx), day).map((row) => ({
        ...row, canEnterActualPayment: !!row.rules?.credit && !row.isPaid && row.bankId === null,
      }));
      const activeBanks = await tx.select().from(banks)
        .where(and(eq(banks.isActive, true), this.inScope(banks.scenarioId)));
      const installments = activeBanks.flatMap((bank) => projectBank(bank, day).rows.filter((row) => row.payment > 0).map((row) => ({
        id: -(bank.id * 1_000_000 + Number(row.month.replace("-", ""))),
        expenseId: null,
        scenarioId: this.scenarioId,
        date: new Date(row.day),
        amount: amount(row.payment),
        plannedAmount: amount(row.payment),
        label: debtTypeLabel(bank.debtType),
        settledAmount: null,
        earlyAmount: null,
        canEnterActualPayment: false,
        isPaid: false,
        settledAt: null,
        bankId: bank.id,
        bankMonth: row.month,
        expenseName: `${bank.name} · Taksit`,
      })));
      return [...entries, ...installments].sort((a, b) => a.date.getTime() - b.date.getTime() || a.id - b.id);
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
  }

  async updateExpenseEntry(id: number, updates: UpdateExpenseEntryRequest): Promise<ExpenseEntry | undefined> {
    const { actualPayment, ...changes } = updates;
    return db.transaction(async (tx) => {
      const scoped = and(eq(expenseEntries.id, id), isNull(expenseEntries.bankId), this.inScope(expenseEntries.scenarioId));
      const [entry] = await tx.select().from(expenseEntries).where(scoped);
      if (!entry) return;
      const parent = changes.expenseId == null ? undefined : exists(tx.select({ id: expenses.id }).from(expenses)
        .where(and(eq(expenses.id, changes.expenseId), this.inScope(expenses.scenarioId))));
      if (entry.expenseId !== null) {
        await tx.select({ id: expenses.id }).from(expenses)
          .where(and(eq(expenses.id, entry.expenseId), this.inScope(expenses.scenarioId))).for("update");
      }
      const rows = entry.expenseId === null ? [] : await this.getExpenseRows(tx, entry.expenseId);
      const row = rows.find((item) => item.id === id);
      if (row?.rules && (changes.amount !== undefined || changes.date !== undefined || changes.expenseId !== undefined)) {
        throw new ScheduleConflict("Kurallı giderin tutarını veya tarihini gider planından düzenleyin.");
      }
      if (actualPayment !== undefined && (!changes.isPaid || !row?.rules?.credit || row.isPaid)) {
        throw new ScheduleConflict("Gerçekleşen tutar, ödenmemiş bir kredi gideri için girilebilir.");
      }
      const calculated = changes.isPaid && row?.rules && !row.isPaid
        ? expenseAmounts(rows, istanbulDay()).find((item) => item.id === id) : undefined;
      const [updated] = await tx.update(expenseEntries).set({
        ...changes,
        settledAmount: changes.isPaid === false ? null
          : calculated && (actualPayment === undefined ? calculated.earlyAmount ?? calculated.amount : amount(cents(actualPayment))),
        settledAt: changes.isPaid === undefined ? undefined : changes.isPaid
          ? sql`coalesce(${expenseEntries.settledAt}, now() at time zone 'UTC')` : null,
      }).where(and(scoped, parent)).returning();
      return updated;
    });
  }

  // === BANKS ===
  async getBanks(): Promise<Bank[]> {
    return await db.select().from(banks).where(this.inScope(banks.scenarioId));
  }

  async getBank(id: number): Promise<Bank | undefined> {
    const [bank] = await db.select().from(banks).where(and(eq(banks.id, id), this.inScope(banks.scenarioId)));
    return bank;
  }

  async createBank(data: CreateBankRequest): Promise<Bank> {
    const today = istanbulDay();
    const [newBank] = await db.insert(banks).values({
      ...data,
      scenarioId: this.scenarioId,
      customPayments: applyPaymentChanges({}, data.customPayments ?? {}),
      balanceDay: today,
      nextPaymentDay: nextDue(today, data.paymentDueDay ?? 5),
    }).returning();
    return newBank;
  }

  async updateBank(id: number, updates: Partial<CreateBankRequest>): Promise<Bank | undefined> {
    return db.transaction(async (tx) => {
      const [bank] = await tx.select().from(banks).where(and(eq(banks.id, id), this.inScope(banks.scenarioId))).for("update");
      if (!bank) return;
      const [updated] = await tx.update(banks).set({
        ...updates,
        ...updatePlanTerms(bank, updates, istanbulDay()),
      }).where(eq(banks.id, id)).returning();
      return updated;
    });
  }

  async recordBankPayment(id: number, input: BankPaymentRequest) {
    return db.transaction(async (tx) => {
      const [bank] = await tx.select().from(banks).where(and(eq(banks.id, id), this.inScope(banks.scenarioId))).for("update");
      if (!bank) return;
      const key = `${id}:${input.requestId}`;
      const [previous] = await tx.select({ amount: expenseEntries.amount }).from(expenseEntries)
        .where(and(eq(expenseEntries.bankPaymentKey, key), this.inScope(expenseEntries.scenarioId))).limit(1);
      if (previous) return previous;

      const now = new Date();
      const today = istanbulDay(now);
      const balanceDay = bank.balanceDay ?? today;
      const principal = cents(bank.totalDebt);
      const costs = interestCharges(bank, principal, balanceDay, today);
      const charges = cents(bank.unpaidCharges) + costs.interest + costs.bsmv + costs.kkdf;
      const debt = principal + charges;
      const installments = input.kind === "installment" ? projectBank(bank, today).rows : [];
      if (input.kind === "installment" && !installments.some((row) => row.month === input.month && row.payment === input.amount)) {
        throw new BankPaymentError("Ödeme planı değişti. Güncel taksit tutarını kontrol edin.");
      }
      const payment = input.kind === "installment" ? Math.min(input.amount, debt) : cents(input.amount);
      if (payment <= 0 || payment > debt) {
        throw new BankPaymentError(`Ödeme tutarı sıfırdan büyük ve kalan borç (${amount(debt)} TL) kadar olmalı.`);
      }
      const installment = input.kind === "installment";
      const advance = installment && installments.find((row) => row.payment > 0)?.month === input.month;
      const due = bank.paymentDueDay ?? 5;
      await tx.update(banks).set({
        totalDebt: amount(principal - Math.max(0, payment - charges)),
        unpaidCharges: amount(Math.max(0, charges - payment)),
        balanceDay: today,
        nextPaymentDay: advance ? dueDay(input.month, due, 1) : bank.nextPaymentDay ?? nextDue(balanceDay, due),
        paidMonths: installment ? [...bank.paidMonths, input.month] : bank.paidMonths,
      }).where(eq(banks.id, id));

      const date = new Date(today);
      const paidAmount = amount(payment);
      const [source] = await tx.insert(expenses).values({
        scenarioId: this.scenarioId,
        name: `${bank.name} · ${installment ? "Taksit ödemesi" : "Ara ödeme"}`,
        label: debtTypeLabel(bank.debtType),
        amount: paidAmount, date, isRecurring: false,
      }).returning({ id: expenses.id });
      await tx.insert(expenseEntries).values({
        expenseId: source.id, date, amount: paidAmount, isPaid: true,
        settledAt: now, bankId: id, bankPaymentKey: key, scenarioId: this.scenarioId,
      });
      return { amount: paidAmount };
    });
  }

  async deleteBank(id: number): Promise<void> {
    await db.delete(banks).where(and(eq(banks.id, id), this.inScope(banks.scenarioId)));
  }
}

export const storage = new DatabaseStorage();
