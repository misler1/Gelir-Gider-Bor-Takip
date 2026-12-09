import { and, eq, inArray, isNull } from "drizzle-orm";
import type { z } from "zod";
import { cardActivity, creditCards } from "@shared/schema";
import {
  billingDates, cardStatements, creditCardLabel, type CreditCardAccount,
  type cardPaymentInput, type cardPurchaseInput, type creditCardInput,
} from "@shared/credit-cards";
import { istanbulDay } from "@shared/bank-debt";
import { amount } from "@shared/bank-plan";
import { db } from "./db";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class CardError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export class CreditCardStorage {
  constructor(private readonly ownerId: number, private readonly scenarioId: number | null) {}

  private scope() {
    return and(eq(creditCards.ownerId, this.ownerId),
      this.scenarioId === null ? isNull(creditCards.scenarioId) : eq(creditCards.scenarioId, this.scenarioId));
  }

  private async lockedCard(tx: Transaction, id: number) {
    const [card] = await tx.select().from(creditCards)
      .where(and(this.scope(), eq(creditCards.id, id))).for("update");
    if (!card) throw new CardError(404, "Kredi kartı bulunamadı.");
    return card;
  }

  private activity(tx: Transaction, cardId: number) {
    return tx.select().from(cardActivity).where(eq(cardActivity.cardId, cardId));
  }

  async list(tx?: Transaction): Promise<CreditCardAccount[]> {
    if (!tx) return db.transaction((snapshot) => this.list(snapshot), {
      isolationLevel: "repeatable read", accessMode: "read only",
    });
    const cards = await tx.select().from(creditCards).where(this.scope()).orderBy(creditCards.id);
    if (!cards.length) return [];
    const activity = await tx.select().from(cardActivity)
      .where(inArray(cardActivity.cardId, cards.map((card) => card.id)))
      .orderBy(cardActivity.day, cardActivity.id);
    const byCard = new Map<number, Omit<(typeof activity)[number], "requestId" | "cardId">[]>();
    for (const { requestId: _requestId, ...row } of activity) {
      const { cardId, ...movement } = row;
      const rows = byCard.get(cardId) ?? [];
      rows.push(movement);
      byCard.set(cardId, rows);
    }
    return cards.map(({ ownerId, scenarioId, ...card }) => ({
      ...card, statements: cardStatements(byCard.get(card.id) ?? []),
    }));
  }

  async create(input: z.output<typeof creditCardInput>) {
    const [card] = await db.insert(creditCards).values({
      ...input, ownerId: this.ownerId, scenarioId: this.scenarioId,
    }).returning({ id: creditCards.id });
    return card;
  }

  update(id: number, input: z.output<typeof creditCardInput>) {
    return db.transaction(async (tx) => {
      await this.lockedCard(tx, id);
      await tx.update(creditCards).set(input).where(eq(creditCards.id, id));
    });
  }

  delete(id: number) {
    return db.transaction(async (tx) => {
      await this.lockedCard(tx, id);
      if ((await this.activity(tx, id)).length) {
        throw new CardError(409, "Hareketi olan kart silinemez. Önce kartın hareketlerini kaldırın.");
      }
      await tx.delete(creditCards).where(eq(creditCards.id, id));
    });
  }

  savePurchase(id: number, input: z.output<typeof cardPurchaseInput>, purchaseId?: number) {
    return db.transaction(async (tx) => {
      const card = await this.lockedCard(tx, id);
      const activity = await this.activity(tx, id);
      const previous = purchaseId === undefined ? undefined : activity.find((row) =>
        row.id === purchaseId && row.kind === "purchase");
      if (purchaseId !== undefined && !previous) throw new CardError(404, "Harcama bulunamadı.");
      const dates = previous && previous.day === input.day ? previous : billingDates(card, input.day, activity);
      const { closesOn, dueOn } = dates;
      if (previous) {
        const statement = cardStatements(activity).find((row) => row.closesOn === previous.closesOn)!;
        const replacement = closesOn === previous.closesOn ? input.cents : 0;
        if (statement.total - previous.cents + replacement < statement.paid) {
          throw new CardError(409, "Bu değişiklik ekstre tutarını ödenen tutarın altına düşürür.");
        }
        await tx.update(cardActivity).set({ ...input, closesOn, dueOn }).where(eq(cardActivity.id, previous.id));
        return { id: previous.id };
      }
      const [saved] = await tx.insert(cardActivity).values({
        ...input, cardId: id, kind: "purchase", closesOn, dueOn,
      }).returning({ id: cardActivity.id });
      return saved;
    });
  }

  pay(id: number, input: z.output<typeof cardPaymentInput>) {
    return db.transaction(async (tx) => {
      await this.lockedCard(tx, id);
      const activity = await this.activity(tx, id);
      const previous = activity.find((row) => row.requestId === input.requestId);
      if (previous) {
        if (previous.cents !== input.cents || previous.day !== input.day || previous.closesOn !== input.closesOn) {
          throw new CardError(409, "Bu ödeme isteği farklı bilgilerle zaten kaydedilmiş.");
        }
        return { id: previous.id };
      }
      const statement = cardStatements(activity).find((row) => row.closesOn === input.closesOn);
      if (!statement) throw new CardError(404, "Ekstre bulunamadı.");
      if (input.day > istanbulDay()) throw new CardError(400, "Ödeme tarihi gelecekte olamaz.");
      if (input.cents > statement.remaining) throw new CardError(409, "Ödeme kalan ekstre borcunu aşamaz.");
      const [saved] = await tx.insert(cardActivity).values({
        ...input, cardId: id, kind: "payment", name: "Ekstre ödemesi", dueOn: statement.dueOn,
      }).returning({ id: cardActivity.id });
      return saved;
    });
  }

  deleteActivity(id: number, activityId: number) {
    return db.transaction(async (tx) => {
      await this.lockedCard(tx, id);
      const activity = await this.activity(tx, id);
      const existing = activity.find((row) => row.id === activityId);
      if (!existing) throw new CardError(404, "Kart hareketi bulunamadı.");
      if (existing.kind === "purchase") {
        const statement = cardStatements(activity).find((row) => row.closesOn === existing.closesOn)!;
        if (existing.cents > statement.remaining) {
          throw new CardError(409, "Harcama silinirse ekstre tutarı ödenen tutarın altına düşer.");
        }
      }
      await tx.delete(cardActivity).where(eq(cardActivity.id, activityId));
    });
  }

  async expenseRows(tx: Transaction) {
    const accounts = await this.list(tx);
    return accounts.flatMap((card) => card.statements.flatMap((statement) => {
      const row = (id: number, value: number, paidOn: string | null) => ({
        id: Number.MIN_SAFE_INTEGER + id,
        ownerId: this.ownerId, scenarioId: this.scenarioId, expenseId: null, bankId: null,
        cardId: card.id, cardClosesOn: statement.closesOn,
        date: new Date(statement.dueOn),
        amount: amount(value), plannedAmount: amount(value),
        label: creditCardLabel, expenseName: card.name,
        earlyAmount: null, canEnterActualPayment: false,
        isPaid: paidOn !== null, settledAt: paidOn ? new Date(paidOn) : null,
        settledAmount: paidOn ? amount(value) : null,
      });
      const payments = statement.payments.map((item) => row(item.id * 2, item.cents, item.day));
      const pending = statement.remaining > 0 ? [
        row(statement.purchases.reduce((id, item) => Math.min(id, item.id), Infinity) * 2 + 1, statement.remaining, null),
      ] : [];
      return [...payments, ...pending];
    }));
  }
}
