
import { db } from "./db";
import { incomes, incomeEntries, expenses, expenseEntries, banks, appAccess, scenarios } from "@shared/schema";

async function seed() {
  console.log("Seeding database...");

  const existing = await Promise.all([
    db.select({ id: appAccess.id }).from(appAccess).limit(1),
    db.select({ id: scenarios.id }).from(scenarios).limit(1),
    db.select({ id: incomes.id }).from(incomes).limit(1),
    db.select({ id: expenses.id }).from(expenses).limit(1),
    db.select({ id: banks.id }).from(banks).limit(1),
  ]);
  if (existing.some((rows) => rows.length > 0)) {
    throw new Error("Örnek kayıtlar yalnızca boş bir test veritabanına eklenebilir.");
  }

  // 1. Create Income
  const [salary] = await db.insert(incomes).values({
    name: "Monthly Salary",
    baseAmount: "5000.00",
    baseDate: new Date(),
    isRecurring: true,
    frequency: "monthly"
  }).returning();

  // Create entries for next 6 months
  const salaryEntries = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    d.setDate(5); // 5th of month
    salaryEntries.push({
      incomeId: salary.id,
      date: d,
      amount: "5000.00",
      isReceived: false
    });
  }
  await db.insert(incomeEntries).values(salaryEntries);

  // 2. Create Expense
  const [rent] = await db.insert(expenses).values({
    name: "Rent",
    amount: "1500.00",
    date: new Date(),
    isRecurring: true,
    frequency: "monthly"
  }).returning();

  // Create entries for next 6 months
  const rentEntries = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    d.setDate(1); // 1st of month
    rentEntries.push({
      expenseId: rent.id,
      date: d,
      amount: "1500.00",
      isPaid: false
    });
  }
  await db.insert(expenseEntries).values(rentEntries);

  // 3. Create Banks
  await db.insert(banks).values([
    {
      name: "Chase Sapphire",
      debtType: "Credit Card",
      totalDebt: "2500.00",
      interestRate: "24.99",
      interestType: "Daily",
      minPaymentAmount: "75.00",
      paymentDueDay: 5,
      isActive: true
    },
    {
      name: "Citi Simplicity",
      debtType: "Credit Card",
      totalDebt: "500.00",
      interestRate: "0.00",
      interestType: "Monthly",
      minPaymentAmount: "25.00",
      paymentDueDay: 15,
      isActive: true
    },
    {
      name: "Bank of America KMH",
      debtType: "KMH",
      totalDebt: "1000.00",
      interestRate: "5.00", // Monthly
      interestType: "Monthly",
      minPaymentAmount: "50.00",
      paymentDueDay: 10,
      isActive: true
    }
  ]);

  console.log("Seeding complete!");
}

seed().catch((error) => { console.error(error); process.exitCode = 1; });
