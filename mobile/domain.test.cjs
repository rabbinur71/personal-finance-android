const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  parseMoney,
  formatMoney,
  sumMoney,
} = require("./node_modules/.cache/personal-finance/domain/money.js");

const {
  isLocalDate,
  today,
  weekRange,
} = require("./node_modules/.cache/personal-finance/domain/dates.js");

const {
  fundBalance,
  monthlySummary,
} = require("./node_modules/.cache/personal-finance/domain/calculations.js");

const {
  validateBudget,
  validateFund,
  validateVariableExpense,
  prepareFixedExpensePayment,
} = require("./node_modules/.cache/personal-finance/domain/validation.js");

const metadata = (id) => ({
  id,
  workspaceId: "family-1",
  createdBy: "user-1",
  createdAtMs: 0,
});

const budget = {
  ...metadata("budget-1"),
  month: "2026-12",
  fixedItems: [
    { id: "rent", name: "House rent", amount: 500000 },
  ],
  variableAmount: 500000,
};

const fund1 = {
  ...metadata("fund-1"),
  date: "2026-12-10",
  amount: 50000,
  spentAmount: 40000,
};

const fund2 = {
  ...metadata("fund-2"),
  date: "2026-12-12",
  amount: 20000,
  spentAmount: 0,
};

const expense = {
  ...metadata("expense-1"),
  date: "2026-12-11",
  fundId: "fund-1",
  itemName: "Groceries",
  amount: 40000,
};

const payment = {
  ...metadata("payment-1"),
  ...prepareFixedExpensePayment(budget, "rent", "2026-12-05", []),
};

test("Monetary precision and formatting", () => {
  assert.equal(parseMoney("500.50"), 50050);
  assert.equal(parseMoney("0.01"), 1);
  assert.equal(parseMoney("10.999"), null);
  assert.equal(parseMoney("-10"), null);
  assert.equal(formatMoney(50050), "৳500.50");
  assert.throws(() => sumMoney([Number.MAX_SAFE_INTEGER, 1]));
});

test("Bangladesh date and weekly boundaries", () => {
  assert.equal(isLocalDate("2026-02-30"), false);
  assert.equal(isLocalDate("2026-12-26"), true);

  assert.equal(
    today(new Date("2026-12-25T18:00:00Z")),
    "2026-12-26",
  );

  assert.deepEqual(weekRange("2026-12-30"), {
    start: "2026-12-26",
    end: "2027-01-01",
  });
});

test("Budget and fund validation", () => {
  assert.doesNotThrow(() => validateBudget(budget));
  assert.doesNotThrow(() => validateFund(fund1));

  assert.throws(() =>
    validateBudget({
      ...budget,
      fixedItems: [...budget.fixedItems, ...budget.fixedItems],
    }),
  );

  assert.throws(() => validateFund({ ...fund1, amount: 0 }));
});

test("Individual fund balances remain separate", () => {
  assert.equal(fundBalance(fund1), 10000);
  assert.equal(fundBalance(fund2), 20000);
  assert.equal(expense.fundId, fund1.id);
});

test("Variable expense validation", () => {
  const nextExpense = {
    ...expense,
    date: "2026-12-12",
    amount: 10000,
  };

  assert.doesNotThrow(() =>
    validateVariableExpense(nextExpense, fund1),
  );

  assert.throws(() =>
    validateVariableExpense(
      { ...nextExpense, amount: 10001 },
      fund1,
    ),
  );

  assert.throws(() =>
    validateVariableExpense(
      { ...nextExpense, date: "2026-12-09" },
      fund1,
    ),
  );

  assert.throws(() =>
    validateVariableExpense(
      { ...nextExpense, workspaceId: "family-2" },
      fund1,
    ),
  );
});

test("Fixed payment uses predefined amount and prevents duplication", () => {
  assert.equal(payment.amount, 500000);
  assert.equal(payment.itemName, "House rent");
  assert.equal("fundId" in payment, false);

  assert.throws(() =>
    prepareFixedExpensePayment(
      budget,
      "rent",
      "2026-12-06",
      [payment],
    ),
  );
});

test("Monthly budget, funds and expenses reconcile independently", () => {
  const summary = monthlySummary(
    budget,
    [fund1, fund2],
    [expense],
    [payment],
  );

  assert.equal(summary.totalBudget, 1000000);
  assert.equal(summary.paidFixed, 500000);
  assert.equal(summary.variableSpent, 40000);
  assert.equal(summary.totalSpent, 540000);
  assert.equal(summary.fundsAdded, 70000);
  assert.equal(summary.availableFundBalance, 30000);
  assert.equal(summary.pendingFixed, 0);
  assert.equal(summary.remainingVariableBudget, 460000);
  assert.equal(summary.remainingBudget, 460000);
  assert.equal(summary.variableFundingGap, 430000);
});


const {
  reportRange,
  groupVariableExpenses,
  periodSummary,
} = require("./node_modules/.cache/personal-finance/domain/reports.js");

test("Daily, weekly and monthly reporting boundaries", () => {
  assert.deepEqual(
    reportRange("daily", "2026-12-13"),
    {
      start: "2026-12-13",
      end: "2026-12-13",
    },
  );

  assert.deepEqual(
    reportRange("weekly", "2026-12-13"),
    {
      start: "2026-12-12",
      end: "2026-12-18",
    },
  );

  assert.deepEqual(
    reportRange("monthly", "2028-02-10"),
    {
      start: "2028-02-01",
      end: "2028-02-29",
    },
  );

  assert.deepEqual(
    reportRange("monthly", "2026-12-26"),
    {
      start: "2026-12-01",
      end: "2026-12-31",
    },
  );
});

test("Split expense allocations are grouped as one expense", () => {
  const first = {
    ...metadata("allocation-1"),
    entryId: "shopping-entry",
    date: "2026-12-13",
    itemName: "Shopping",
    fundId: "fund-1",
    amount: 10000,
  };

  const second = {
    ...metadata("allocation-2"),
    entryId: "shopping-entry",
    date: "2026-12-13",
    itemName: "Shopping",
    fundId: "fund-2",
    amount: 18000,
  };

  const legacy = {
    ...metadata("legacy-entry"),
    date: "2026-12-11",
    itemName: "Groceries",
    fundId: "fund-1",
    amount: 40000,
  };

  const grouped = groupVariableExpenses([
    first,
    second,
    legacy,
  ]);

  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].id, "shopping-entry");
  assert.equal(grouped[0].amount, 28000);
  assert.equal(grouped[0].allocations.length, 2);
  assert.equal(grouped[1].amount, 40000);

  assert.throws(
    () => groupVariableExpenses([
      first,
      {
        ...second,
        itemName: "Different expense",
      },
    ]),
    /Inconsistent expense allocations/,
  );

  assert.throws(
    () => groupVariableExpenses([
      first,
      {
        ...second,
        fundId: first.fundId,
      },
    ]),
    /Inconsistent expense allocations/,
  );
});

test("Late fixed payment retains its original budget month", () => {
  const decemberBudget = {
    ...metadata("december-budget"),
    month: "2026-12",
    fixedItems: [
      {
        id: "rent",
        name: "House rent",
        amount: 450000,
      },
    ],
    variableAmount: 600000,
  };

  const prepared = prepareFixedExpensePayment(
    decemberBudget,
    "rent",
    "2027-01-05",
    [],
  );

  assert.equal(prepared.budgetMonth, "2026-12");
  assert.equal(prepared.date, "2027-01-05");
  assert.equal(prepared.amount, 450000);

  assert.throws(
    () => prepareFixedExpensePayment(
      decemberBudget,
      "rent",
      "2026-11-30",
      [],
    ),
    /Payment date cannot precede the budget month/,
  );
});

test("Historical reports reconcile funds and late payments", () => {
  const decemberBudget = {
    ...metadata("december-budget"),
    month: "2026-12",
    fixedItems: [
      {
        id: "rent",
        name: "House rent",
        amount: 450000,
      },
    ],
    variableAmount: 600000,
  };

  const funds = [
    {
      ...metadata("fund-1"),
      date: "2026-12-10",
      amount: 50000,
      spentAmount: 50000,
    },
    {
      ...metadata("fund-2"),
      date: "2026-12-12",
      amount: 20000,
      spentAmount: 18000,
    },
  ];

  const expenses = [
    {
      ...metadata("groceries"),
      date: "2026-12-11",
      itemName: "Groceries",
      fundId: "fund-1",
      amount: 40000,
    },
    {
      ...metadata("allocation-1"),
      entryId: "shopping",
      date: "2026-12-13",
      itemName: "Shopping",
      fundId: "fund-1",
      amount: 10000,
    },
    {
      ...metadata("allocation-2"),
      entryId: "shopping",
      date: "2026-12-13",
      itemName: "Shopping",
      fundId: "fund-2",
      amount: 18000,
    },
  ];

  const payments = [
    {
      ...metadata("payment-1"),
      ...prepareFixedExpensePayment(
        decemberBudget,
        "rent",
        "2027-01-05",
        [],
      ),
    },
  ];

  const december = periodSummary(
    "family-1",
    reportRange("monthly", "2026-12-26"),
    funds,
    expenses,
    payments,
  );

  assert.equal(december.openingBalance, 0);
  assert.equal(december.fundsAdded, 70000);
  assert.equal(december.variableSpent, 68000);
  assert.equal(december.fixedSpent, 0);
  assert.equal(december.closingBalance, 2000);
  assert.equal(december.expenseCount, 2);

  const weekly = periodSummary(
    "family-1",
    reportRange("weekly", "2026-12-13"),
    funds,
    expenses,
    payments,
  );

  assert.equal(weekly.openingBalance, 10000);
  assert.equal(weekly.fundsAdded, 20000);
  assert.equal(weekly.variableSpent, 28000);
  assert.equal(weekly.closingBalance, 2000);
  assert.equal(weekly.expenseCount, 1);

  const january = periodSummary(
    "family-1",
    reportRange("monthly", "2027-01-05"),
    funds,
    expenses,
    payments,
  );

  assert.equal(january.openingBalance, 2000);
  assert.equal(january.fundsAdded, 0);
  assert.equal(january.variableSpent, 0);
  assert.equal(january.fixedSpent, 450000);
  assert.equal(january.closingBalance, 2000);
  assert.equal(january.expenseCount, 1);

  const budgetResult = monthlySummary(
    decemberBudget,
    funds,
    expenses,
    payments,
  );

  assert.equal(budgetResult.paidFixed, 450000);
  assert.equal(budgetResult.variableSpent, 68000);
  assert.equal(budgetResult.pendingFixed, 0);
  assert.equal(budgetResult.remainingBudget, 532000);
});