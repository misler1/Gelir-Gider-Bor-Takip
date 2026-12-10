
import { Router, type Express, type NextFunction, type Request, type Response } from "express";
import type { Server } from "http";
import { BankPaymentError, DatabaseStorage, ScheduleConflict } from "./storage";
import { api } from "@shared/routes";
import { scenarioInput } from "@shared/schema";
import { createScenario, findScenario, listScenarios } from "./scenarios";
import { z } from "zod";
import { istanbulDay } from "@shared/bank-debt";
import { projectBank } from "@shared/bank-plan";
import { cardPaymentInput, cardPurchaseInput, creditCardInput, creditCardsPath } from "@shared/credit-cards";
import { CardError } from "./credit-cards";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  const ledger = Router();
  const handle = (handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => { void handler(req, res, next).catch(next); };
  const relative = (path: string) => path.slice("/api".length);
  const scopedStorage = (res: Response) => res.locals.ledger as DatabaseStorage;
  const owner = (res: Response) => res.locals.session.ownerId as number;

  app.get("/api/scenarios", handle(async (_req, res) => {
    res.json(await listScenarios(owner(res)));
  }));
  app.post("/api/scenarios", handle(async (req, res) => {
    const input = scenarioInput.safeParse(req.body);
    if (!input.success) return res.status(400).json({ message: "Senaryo adını ve başlangıç seçimini kontrol edin." });
    const scenario = await createScenario(owner(res), input.data);
    if (!scenario) return res.status(409).json({ message: "Bu adda bir senaryo zaten var." });
    res.status(201).json(scenario);
  }));
  app.get("/api/scenarios/:scenarioId", handle(async (req, res) => {
    const scenario = await findScenario(owner(res), Number(req.params.scenarioId));
    if (!scenario) return res.status(404).json({ message: "Senaryo bulunamadı." });
    res.json(scenario);
  }));
  app.use("/api/scenarios/:scenarioId", handle(async (req, res, next) => {
    const ownerId = owner(res);
    const scenario = await findScenario(ownerId, Number(req.params.scenarioId));
    if (!scenario) return res.status(404).json({ message: "Senaryo bulunamadı." });
    res.locals.ledger = new DatabaseStorage(ownerId, scenario.id);
    next();
  }), ledger);
  app.use("/api", (_req, res, next) => {
    res.locals.ledger = new DatabaseStorage(owner(res));
    next();
  }, ledger);

  const cardsPath = relative(creditCardsPath);
  const cardId = z.coerce.number().int().min(1).max(2147483647);
  const cardRequest = (handler: (req: Request, res: Response) => Promise<unknown>) => handle(async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof CardError) return res.status(error.status).json({ message: error.message });
      if (error instanceof z.ZodError) return res.status(400).json({ message: "Kart, tarih ve tutar bilgilerini kontrol edin." });
      next(error);
    }
  });
  ledger.get(cardsPath, cardRequest(async (_req, res) => res.json(await scopedStorage(res).cards.list())));
  ledger.post(cardsPath, cardRequest(async (req, res) => {
    res.status(201).json(await scopedStorage(res).cards.create(creditCardInput.parse(req.body)));
  }));
  ledger.put(`${cardsPath}/:id`, cardRequest(async (req, res) => {
    await scopedStorage(res).cards.update(cardId.parse(req.params.id), creditCardInput.parse(req.body));
    res.sendStatus(204);
  }));
  ledger.delete(`${cardsPath}/:id`, cardRequest(async (req, res) => {
    await scopedStorage(res).cards.delete(cardId.parse(req.params.id));
    res.sendStatus(204);
  }));
  ledger.post(`${cardsPath}/:id/purchases`, cardRequest(async (req, res) => {
    res.status(201).json(await scopedStorage(res).cards.savePurchase(cardId.parse(req.params.id), cardPurchaseInput.parse(req.body)));
  }));
  ledger.put(`${cardsPath}/:id/purchases/:activityId`, cardRequest(async (req, res) => {
    res.json(await scopedStorage(res).cards.savePurchase(cardId.parse(req.params.id), cardPurchaseInput.parse(req.body),
      cardId.parse(req.params.activityId)));
  }));
  ledger.post(`${cardsPath}/:id/payments`, cardRequest(async (req, res) => {
    res.status(201).json(await scopedStorage(res).cards.pay(cardId.parse(req.params.id), cardPaymentInput.parse(req.body)));
  }));
  ledger.delete(`${cardsPath}/:id/activity/:activityId`, cardRequest(async (req, res) => {
    await scopedStorage(res).cards.deleteActivity(cardId.parse(req.params.id), cardId.parse(req.params.activityId));
    res.sendStatus(204);
  }));

  // === INCOMES ===
  ledger.get(relative(api.incomes.list.path), handle(async (req, res) => {
    const incomes = await scopedStorage(res).getIncomes();
    res.json(incomes);
  }));

  ledger.get(relative(api.incomes.get.path), handle(async (req, res) => {
    const income = await scopedStorage(res).getIncome(Number(req.params.id));
    if (!income) return res.status(404).json({ message: "Gelir bulunamadı." });
    res.json(income);
  }));

  ledger.post(relative(api.incomes.create.path), handle(async (req, res) => {
    try {
      // Explicitly transform inputs if needed before parsing
      const body = {
        ...req.body,
        baseAmount: String(req.body.baseAmount),
        baseDate: new Date(req.body.baseDate),
        monthlySchedule: req.body.monthlySchedule?.map((s: any) => ({
          ...s,
          amount: String(s.amount),
          date: new Date(s.date).toISOString()
        })) || []
      };
      const input = api.incomes.create.input.parse(body);
      const income = await scopedStorage(res).createIncome(input);
      res.status(201).json(income);
    } catch (err) {
      if (err instanceof ScheduleConflict) return res.status(409).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  ledger.put(relative(api.incomes.update.path), handle(async (req, res) => {
    try {
      const body = {
        ...req.body,
        baseAmount: req.body.baseAmount ? String(req.body.baseAmount) : undefined,
        baseDate: req.body.baseDate ? new Date(req.body.baseDate) : undefined,
        monthlySchedule: req.body.monthlySchedule?.map((s: any) => ({
          ...s,
          amount: String(s.amount),
          date: new Date(s.date).toISOString()
        }))
      };
      const input = api.incomes.update.input.parse(body);
      const updated = await scopedStorage(res).updateIncome(Number(req.params.id), input);
      if (!updated) return res.status(404).json({ message: "Gelir bulunamadı." });
      res.json(updated);
    } catch (err) {
      if (err instanceof ScheduleConflict) return res.status(409).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  ledger.delete(relative(api.incomes.delete.path), handle(async (req, res, next) => {
    try {
      await scopedStorage(res).deleteIncome(Number(req.params.id));
      res.sendStatus(204);
    } catch (err) {
      if (err instanceof ScheduleConflict) return res.status(409).json({ message: err.message });
      next(err);
    }
  }));

  // === INCOME ENTRIES ===
  ledger.get(relative(api.incomeEntries.list.path), handle(async (req, res) => {
    const entries = await scopedStorage(res).getIncomeEntries();
    res.json(entries);
  }));

  ledger.put(relative(api.incomeEntries.update.path), handle(async (req, res) => {
    try {
      const input = api.incomeEntries.update.input.parse(req.body);
      const updated = await scopedStorage(res).updateIncomeEntry(Number(req.params.id), input);
      if (!updated) return res.status(404).json({ message: "Gelir hareketi bulunamadı." });
      res.json(updated);
    } catch (err) {
      if (err instanceof ScheduleConflict) return res.status(409).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  // === EXPENSES ===
  ledger.get(relative(api.expenses.list.path), handle(async (req, res) => {
    const expenses = await scopedStorage(res).getExpenses();
    res.json(expenses);
  }));

  ledger.get(relative(api.expenses.get.path), handle(async (req, res) => {
    const expense = await scopedStorage(res).getExpense(Number(req.params.id));
    if (!expense) return res.status(404).json({ message: "Gider bulunamadı." });
    res.json(expense);
  }));

  ledger.post(relative(api.expenses.create.path), handle(async (req, res) => {
    try {
      const body = {
        ...req.body,
        amount: String(req.body.amount),
        date: new Date(req.body.date),
        monthlySchedule: req.body.monthlySchedule?.map((s: any) => ({
          ...s,
          amount: String(s.amount),
          date: new Date(s.date).toISOString()
        })) || []
      };
      const input = api.expenses.create.input.parse(body);
      const expense = await scopedStorage(res).createExpense(input);
      res.status(201).json(expense);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  ledger.put(relative(api.expenses.update.path), handle(async (req, res) => {
    try {
      const body = {
        ...req.body,
        amount: req.body.amount ? String(req.body.amount) : undefined,
        date: req.body.date ? new Date(req.body.date) : undefined,
        monthlySchedule: req.body.monthlySchedule?.map((s: any) => ({
          ...s,
          amount: String(s.amount),
          date: new Date(s.date).toISOString()
        }))
      };
      const input = api.expenses.update.input.parse(body);
      const updated = await scopedStorage(res).updateExpense(Number(req.params.id), input);
      if (!updated) return res.status(404).json({ message: "Gider bulunamadı." });
      res.json(updated);
    } catch (err) {
      if (err instanceof BankPaymentError || err instanceof ScheduleConflict) return res.status(409).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  ledger.delete(relative(api.expenses.delete.path), handle(async (req, res, next) => {
    try {
      await scopedStorage(res).deleteExpense(Number(req.params.id));
      res.sendStatus(204);
    } catch (error) {
      if (error instanceof BankPaymentError) return res.status(409).json({ message: error.message });
      next(error);
    }
  }));

  // === EXPENSE ENTRIES ===
  ledger.get(relative(api.expenseEntries.list.path), handle(async (_req, res, next) => {
    try {
      res.json(await scopedStorage(res).getExpenseEntries());
    } catch (error) {
      next(error);
    }
  }));

  ledger.put(relative(api.expenseEntries.update.path), handle(async (req, res) => {
    try {
      const input = api.expenseEntries.update.input.parse(req.body);
      const updated = await scopedStorage(res).updateExpenseEntry(Number(req.params.id), input);
      if (!updated) return res.status(404).json({ message: "Düzenlenebilir gider hareketi bulunamadı." });
      res.json(updated);
    } catch (err) {
      if (err instanceof ScheduleConflict) return res.status(409).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  // === BANKS ===
  ledger.get(relative(api.banks.list.path), handle(async (req, res) => {
    const banks = await scopedStorage(res).getBanks();
    res.json(banks);
  }));

  ledger.get(relative(api.banks.get.path), handle(async (req, res) => {
    const bank = await scopedStorage(res).getBank(Number(req.params.id));
    if (!bank) return res.status(404).json({ message: "Banka bulunamadı." });
    res.json(bank);
  }));

  ledger.get(relative(api.banks.plan.path), handle(async (req, res, next) => {
    try {
      const bank = await scopedStorage(res).getBank(Number(req.params.id));
      if (!bank) return res.status(404).json({ message: "Banka bulunamadı." });
      res.json({
        ...projectBank(bank, istanbulDay()),
        externalPayments: await scopedStorage(res).getExternalBankPayments(bank.id),
      });
    } catch (error) {
      next(error);
    }
  }));

  ledger.post(relative(api.banks.pay.path), handle(async (req, res, next) => {
    try {
      const input = api.banks.pay.input.parse(req.body);
      const payment = await scopedStorage(res).recordBankPayment(Number(req.params.id), input);
      if (!payment) return res.status(404).json({ message: "Banka bulunamadı." });
      res.status(201).json(payment);
    } catch (error) {
      if (error instanceof z.ZodError) return res.status(400).json({ message: "Ödeme bilgilerini kontrol edin." });
      if (error instanceof BankPaymentError) return res.status(409).json({ message: error.message });
      next(error);
    }
  }));

  ledger.post(relative(api.banks.create.path), handle(async (req, res) => {
    try {
      const body = {
        ...req.body,
        totalDebt: String(req.body.totalDebt),
        interestRate: String(req.body.interestRate),
        minPaymentType: req.body.minPaymentType || "amount",
        minPaymentAmount: String(req.body.minPaymentAmount)
      };
      const input = api.banks.create.input.parse(body);
      const bank = await scopedStorage(res).createBank(input);
      res.status(201).json(bank);
    } catch (err) {
      if (err instanceof BankPaymentError) return res.status(400).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  ledger.put(relative(api.banks.update.path), handle(async (req, res) => {
    try {
      const input = api.banks.update.input.parse(req.body);
      const bank = await scopedStorage(res).updateBank(Number(req.params.id), input);
      if (!bank) return res.status(404).json({ message: "Banka bulunamadı." });
      res.json(bank);
    } catch (err) {
      if (err instanceof BankPaymentError) return res.status(400).json({ message: err.message });
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].code === "custom" ? err.errors[0].message : "Girilen bilgileri kontrol edin.",
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(500).json({ message: "Sunucuda bir hata oluştu. Tekrar deneyin." });
    }
  }));

  ledger.delete(relative(api.banks.delete.path), handle(async (req, res) => {
    await scopedStorage(res).deleteBank(Number(req.params.id));
    res.sendStatus(204);
  }));

  return httpServer;
}
