import { z } from "zod";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/);
const text = z.string().max(10000);
const number = z.number().finite();
const amount = number.min(0.01).lt(1e12);
const day = number.int().min(1).max(31);
const row = z.object({ id, userId: id, createdAt: number });
const named = row.extend({ name: text, color: text, icon: text.nullish() });
const date = text.refine((v) => Number.isFinite(Date.parse(v)));
const template = z.object({
  id,
  name: text,
  amount,
  type: z.enum(["income", "expense"]),
  category: text,
  accountId: id.nullish(),
  note: text.nullish(),
  tags: z.array(text).optional(),
});
const settings = z.object({
  payoffBaseline: z
    .array(
      z.object({
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
        remaining: number.nonnegative(),
      }),
    )
    .max(360)
    .optional(),
  monthlyBudget: number.optional(),
  paydayDate: day.optional(),
  lendReminderDays: number.optional(),
  categoryBudgets: z.record(number).optional(),
  quickTemplates: z.array(template).optional(),
  planning: z.record(z.union([number, z.boolean()])).optional(),
  assets: z
    .array(
      z.object({
        id,
        name: text,
        category: text,
        costBasis: number,
        currentValue: number,
        note: text.nullish(),
        updatedAt: number,
      }),
    )
    .optional(),
});

// Allow-list fields. Neither integration credentials nor device sessions are exported.
export const backupSchema = z.object({
  version: z.literal(1),
  owner: id,
  exportedAt: date,
  settings: settings.nullable(),
  accounts: z.array(
    named.extend({ initialBalance: number, bankSymbol: text.nullish() }),
  ),
  debts: z.array(
    named.extend({
      totalAmount: number,
      remainingAmount: number,
      prepayment: z.enum(["locked", "partial", "full"]).optional(),
      minimumPayment: number.nonnegative().optional(),
      closingFeePercent: number.min(0).max(100).optional(),
      interestRate: number.nullish(),
      dueDate: day.nullish(),
      installments: z
        .array(z.object({ date: z.string().date(), amount }))
        .min(1)
        .nullish(),
    }),
  ),
  goals: z.array(
    named.extend({
      targetAmount: number,
      currentAmount: number,
      deadline: date.nullish(),
    }),
  ),
  subscriptions: z.array(
    named.extend({
      amount,
      accountId: id,
      category: text,
      cycle: z.enum(["monthly", "yearly"]),
      nextBillingDate: date,
      billingDay: day.optional(),
      isActive: z.boolean(),
    }),
  ),
  transactions: z.array(
    row
      .extend({
        amount,
        type: z.enum(["income", "expense", "transfer"]),
        category: text,
        date,
        note: text.nullish(),
        tags: z.array(text).optional(),
        accountId: id.nullish(),
        toAccountId: id.nullish(),
        debtId: id.nullish(),
        debtInterest: number.nonnegative().nullish(),
        goalId: id.nullish(),
        subscriptionId: id.optional(),
      subscriptionDueDate: z.string().date().optional(),
        repayDueDate: date.nullish(),
        isForgiven: z.boolean().optional(),
        forgivenAt: number.nullish(),
        slipHash: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .optional(),
      })
      .refine(
        (t) =>
          t.debtInterest == null ||
          (t.type === "expense" && !!t.debtId && t.debtInterest <= t.amount),
      ),
  ),
});
export type Backup = z.infer<typeof backupSchema>;
export const groups = [
  "accounts",
  "debts",
  "goals",
  "subscriptions",
  "transactions",
] as const;
export function validateBackup(input: unknown, uid: string) {
  const data = backupSchema.parse(input);
  if (data.owner !== uid) throw Error("owner");
  for (const group of groups) {
    const ids = new Set<string>();
    for (const item of data[group]) {
      if (item.userId !== uid || ids.has(item.id))
        throw Error("invalid record");
      ids.add(item.id);
    }
  }
  return data;
}
