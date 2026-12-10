
import { z } from 'zod';
import type { BankPaymentResult, BankProjection } from './bank-debt';
import { 
  insertIncomeSchema, 
  insertIncomeEntrySchema,
  insertExpenseSchema, 
  insertExpenseEntrySchema,
  insertBankSchema,
  incomes,
  incomeEntries,
  expenses,
  expenseEntries,
  banks
} from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

const bankPaymentRequestId = z.union([z.string().uuid(), z.string().regex(/^[A-Za-z0-9_-]{21}$/)]);

export const api = {
  incomes: {
    list: {
      method: 'GET' as const,
      path: '/api/incomes',
      responses: {
        200: z.array(z.custom<typeof incomes.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/incomes/:id',
      responses: {
        200: z.custom<typeof incomes.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/incomes',
      input: insertIncomeSchema,
      responses: {
        201: z.custom<typeof incomes.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/incomes/:id',
      input: insertIncomeSchema.partial(),
      responses: {
        200: z.custom<typeof incomes.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/incomes/:id',
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    }
  },
  incomeEntries: {
    list: {
      method: 'GET' as const,
      path: '/api/income-entries',
      responses: {
        200: z.array(z.custom<typeof incomeEntries.$inferSelect & {
          incomeName: string; label: string | null; plannedAmount: string;
        }>()),
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/income-entries/:id',
      input: insertIncomeEntrySchema.partial(),
      responses: {
        200: z.custom<typeof incomeEntries.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  expenses: {
    list: {
      method: 'GET' as const,
      path: '/api/expenses',
      responses: {
        200: z.array(z.custom<typeof expenses.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/expenses/:id',
      responses: {
        200: z.custom<typeof expenses.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/expenses',
      input: insertExpenseSchema,
      responses: {
        201: z.custom<typeof expenses.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/expenses/:id',
      input: insertExpenseSchema.partial(),
      responses: {
        200: z.custom<typeof expenses.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/expenses/:id',
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    }
  },
  expenseEntries: {
    list: {
      method: 'GET' as const,
      path: '/api/expense-entries',
      responses: {
        200: z.array(z.custom<Omit<typeof expenseEntries.$inferSelect, "bankPaymentKey"> & {
          expenseName: string;
          bankMonth?: string;
          cardId?: number;
          cardClosesOn?: string;
          label: string | null;
          plannedAmount: string;
          earlyAmount: string | null;
          canEnterActualPayment: boolean;
        }>()),
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/expense-entries/:id',
      input: insertExpenseEntrySchema.partial(),
      responses: {
        200: z.custom<typeof expenseEntries.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  banks: {
    plan: {
      method: 'GET' as const,
      path: '/api/banks/:id/plan',
      responses: { 200: z.custom<BankProjection>() },
    },
    pay: {
      method: 'POST' as const,
      path: '/api/banks/:id/payments',
      input: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('installment'), external: z.boolean().optional(), requestId: bankPaymentRequestId, month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), amount: z.number().int().positive().safe() }),
        z.object({ kind: z.literal('extra'), external: z.boolean().optional(), requestId: bankPaymentRequestId, amount: z.string().trim().regex(/^\d{1,12}(?:[.,]\d{1,2})?$/) }),
      ]),
      responses: { 201: z.custom<BankPaymentResult>() },
    },
    list: {
      method: 'GET' as const,
      path: '/api/banks',
      responses: {
        200: z.array(z.custom<typeof banks.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/banks/:id',
      responses: {
        200: z.custom<typeof banks.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/banks',
      input: insertBankSchema,
      responses: {
        201: z.custom<typeof banks.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/banks/:id',
      input: insertBankSchema.partial(),
      responses: {
        200: z.custom<typeof banks.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/banks/:id',
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
};

export type BankPaymentRequest = z.infer<typeof api.banks.pay.input>;

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
