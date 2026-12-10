import { and, eq, inArray, isNull, type Column } from "drizzle-orm";
import type { z } from "zod";
import { banks, externalBankPayments, cardActivity, creditCards, expenses, expenseEntries, incomes, incomeEntries, scenarios, scenarioInput } from "@shared/schema";
import { db } from "./db";

export function listScenarios(ownerId: number) {
  return db.select().from(scenarios).where(eq(scenarios.ownerId, ownerId)).orderBy(scenarios.id);
}

export async function findScenario(ownerId: number, id: number) {
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return;
  const [scenario] = await db.select().from(scenarios).where(and(eq(scenarios.id, id), eq(scenarios.ownerId, ownerId)));
  return scenario;
}

export function createScenario(ownerId: number, input: z.infer<typeof scenarioInput>) {
  const main = (table: { ownerId: Column; scenarioId: Column }) =>
    and(eq(table.ownerId, ownerId), isNull(table.scenarioId));
  return db.transaction(async (tx) => {
    const [scenario] = await tx.insert(scenarios).values({ ...input, ownerId })
      .onConflictDoNothing({ target: [scenarios.ownerId, scenarios.name] }).returning();
    if (!scenario || input.start === "empty") return scenario;

    const incomeIds = new Map<number, number>();
    const advanceLinks = new Map<number, number>();
    const expenseIds = new Map<number, number>();
    const bankIds = new Map<number, number>();
    const scenarioId = scenario.id;

    for (const { id, ...original } of await tx.select().from(incomes).where(main(incomes))) {
      const [copy] = await tx.insert(incomes).values({ ...original, scenarioId }).returning({ id: incomes.id });
      incomeIds.set(id, copy.id);
      if (original.rules?.advanceFor) advanceLinks.set(copy.id, original.rules.advanceFor);
    }
    for (const [id, mainSalaryId] of advanceLinks) {
      const advanceFor = incomeIds.get(mainSalaryId);
      await tx.update(incomes).set({ rules: advanceFor ? { advanceFor } : null })
        .where(and(eq(incomes.id, id), eq(incomes.ownerId, ownerId), eq(incomes.scenarioId, scenarioId)));
    }
    for (const { id, ...original } of await tx.select().from(expenses).where(main(expenses))) {
      const [copy] = await tx.insert(expenses).values({ ...original, scenarioId }).returning({ id: expenses.id });
      expenseIds.set(id, copy.id);
    }
    for (const { id, ...original } of await tx.select().from(banks).where(main(banks))) {
      const [copy] = await tx.insert(banks).values({ ...original, scenarioId }).returning({ id: banks.id });
      bankIds.set(id, copy.id);
    }
    if (bankIds.size) {
      const payments = await tx.select().from(externalBankPayments)
        .where(inArray(externalBankPayments.bankId, [...bankIds.keys()]));
      for (let offset = 0; offset < payments.length; offset += 500) {
        await tx.insert(externalBankPayments).values(payments.slice(offset, offset + 500).map((row) => ({
          ...row, bankId: bankIds.get(row.bankId)!,
        })));
      }
    }

    const incomeRows = await tx.select().from(incomeEntries).where(main(incomeEntries));
    for (let offset = 0; offset < incomeRows.length; offset += 500) {
      await tx.insert(incomeEntries).values(incomeRows.slice(offset, offset + 500).map(({ id, ...original }) => ({
        ...original, scenarioId,
        incomeId: original.incomeId === null ? null : incomeIds.get(original.incomeId) ?? null,
      })));
    }
    const expenseRows = await tx.select().from(expenseEntries).where(main(expenseEntries));
    for (let offset = 0; offset < expenseRows.length; offset += 500) {
      await tx.insert(expenseEntries).values(expenseRows.slice(offset, offset + 500).map(({ id, ...original }) => {
        const bankCopyId = original.bankId === null ? undefined : bankIds.get(original.bankId);
        const originalKey = original.bankPaymentKey;
        return {
          ...original, scenarioId,
          expenseId: original.expenseId === null ? null : expenseIds.get(original.expenseId) ?? null,
          // Keep historical payments marked even if the bank has since been deleted.
          bankId: bankCopyId ?? original.bankId,
          bankPaymentKey: originalKey === null ? null
            : bankCopyId && originalKey.startsWith(`${original.bankId}:`)
              ? `${bankCopyId}:${originalKey.slice(originalKey.indexOf(":") + 1)}`
              : `scenario:${scenarioId}:${id}`,
        };
      }));
    }

    const cardIds = new Map<number, number>();
    for (const { id, ...original } of await tx.select().from(creditCards).where(main(creditCards))) {
      const [copy] = await tx.insert(creditCards).values({ ...original, scenarioId }).returning({ id: creditCards.id });
      cardIds.set(id, copy.id);
    }
    if (cardIds.size) {
      const rows = await tx.select().from(cardActivity).where(inArray(cardActivity.cardId, [...cardIds.keys()]));
      for (let offset = 0; offset < rows.length; offset += 500) {
        await tx.insert(cardActivity).values(rows.slice(offset, offset + 500).map(({ id, ...row }) => ({
          ...row, cardId: cardIds.get(row.cardId)!,
        })));
      }
    }

    return scenario;
  }, { isolationLevel: "repeatable read" });
}
