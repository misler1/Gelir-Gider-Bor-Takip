import { eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { banks, expenses, expenseEntries, incomes, incomeEntries, scenarios, scenarioInput } from "@shared/schema";
import { db } from "./db";

export function listScenarios() {
  return db.select().from(scenarios).orderBy(scenarios.id);
}

export async function findScenario(id: number) {
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return;
  const [scenario] = await db.select().from(scenarios).where(eq(scenarios.id, id));
  return scenario;
}

export function createScenario(input: z.infer<typeof scenarioInput>) {
  return db.transaction(async (tx) => {
    const [scenario] = await tx.insert(scenarios).values(input).onConflictDoNothing({ target: scenarios.name }).returning();
    if (!scenario || input.start === "empty") return scenario;

    const incomeIds = new Map<number, number>();
    const advanceLinks = new Map<number, number>();
    const expenseIds = new Map<number, number>();
    const bankIds = new Map<number, number>();
    const scenarioId = scenario.id;

    for (const { id, ...original } of await tx.select().from(incomes).where(isNull(incomes.scenarioId))) {
      const [copy] = await tx.insert(incomes).values({ ...original, scenarioId }).returning({ id: incomes.id });
      incomeIds.set(id, copy.id);
      if (original.rules?.advanceFor) advanceLinks.set(copy.id, original.rules.advanceFor);
    }
    for (const [id, mainSalaryId] of advanceLinks) {
      const advanceFor = incomeIds.get(mainSalaryId);
      await tx.update(incomes).set({ rules: advanceFor ? { advanceFor } : null }).where(eq(incomes.id, id));
    }
    for (const { id, ...original } of await tx.select().from(expenses).where(isNull(expenses.scenarioId))) {
      const [copy] = await tx.insert(expenses).values({ ...original, scenarioId }).returning({ id: expenses.id });
      expenseIds.set(id, copy.id);
    }
    for (const { id, ...original } of await tx.select().from(banks).where(isNull(banks.scenarioId))) {
      const [copy] = await tx.insert(banks).values({ ...original, scenarioId }).returning({ id: banks.id });
      bankIds.set(id, copy.id);
    }

    const incomeRows = await tx.select().from(incomeEntries).where(isNull(incomeEntries.scenarioId));
    for (let offset = 0; offset < incomeRows.length; offset += 500) {
      await tx.insert(incomeEntries).values(incomeRows.slice(offset, offset + 500).map(({ id, ...original }) => ({
        ...original, scenarioId,
        incomeId: original.incomeId === null ? null : incomeIds.get(original.incomeId) ?? null,
      })));
    }
    const expenseRows = await tx.select().from(expenseEntries).where(isNull(expenseEntries.scenarioId));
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

    return scenario;
  }, { isolationLevel: "repeatable read" });
}
