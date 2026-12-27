const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  calculateCashRepayable,
  distributeInstallments,
  redistributeCashInstallments,
} = require("./node_modules/.cache/personal-finance/domain/loanCalculations.js");

const {
  generateLoanDueDates,
  isLoanDueTime,
} = require("./node_modules/.cache/personal-finance/domain/loanSchedule.js");

const {
  validateLoanCreation,
  prepareLoanPayment,
} = require("./node_modules/.cache/personal-finance/domain/loanValidation.js");

const {
  getInstallmentStatus,
  summarizeLoanDashboard,
} = require("./node_modules/.cache/personal-finance/domain/loanReports.js");

const loan = {
  id: "loan-1",
  ownerUserId: "user-1",
  createdAtMs: 0,
  type: "cash",
  direction: "received",
  personName: "Test person",
  loanDate: "2026-12-01",
  principalAmount: 100000,
  totalRepayable: 100000,
  installmentCount: 2,
  repaymentFrequency: "monthly",
  interest: { mode: "none" },
};

const installment = (sequence, dueDate, paidAmount = 0) => ({
  id: `installment-${sequence}`,
  ownerUserId: loan.ownerUserId,
  createdAtMs: 0,
  loanId: loan.id,
  sequence,
  dueDate,
  amount: 50000,
  paidAmount,
});

test("Cash loan interest calculations", () => {
  assert.equal(
    calculateCashRepayable(100000, { mode: "none" }),
    100000,
  );

  assert.equal(
    calculateCashRepayable(100000, {
      mode: "amount",
      amount: 5000,
    }),
    105000,
  );

  assert.equal(
    calculateCashRepayable(100000, {
      mode: "rate",
      rateBps: 500,
    }),
    105000,
  );
});

test("Installments preserve monetary precision", () => {
  assert.deepEqual(
    distributeInstallments(10001, 3),
    [3334, 3334, 3333],
  );

  assert.throws(() => distributeInstallments(100, 0));
  assert.throws(() => distributeInstallments(2, 3));
});

test("Edited installments redistribute the remaining amount", () => {
  assert.deepEqual(
    redistributeCashInstallments(10000, 3, 0, 4000),
    [4000, 3000, 3000],
  );

  assert.deepEqual(
    redistributeCashInstallments(10000, 3, 1, 4000),
    [3000, 4000, 3000],
  );

  assert.throws(() =>
    redistributeCashInstallments(10000, 3, 0, 10000),
  );
});

test("Monthly dates handle month-end and leap years", () => {
  assert.deepEqual(
    generateLoanDueDates("2027-01-31", 3, "monthly"),
    ["2027-01-31", "2027-02-28", "2027-03-31"],
  );

  assert.deepEqual(
    generateLoanDueDates("2028-01-31", 3, "monthly"),
    ["2028-01-31", "2028-02-29", "2028-03-31"],
  );

  assert.deepEqual(
    generateLoanDueDates("2026-12-27", 2, "weekly"),
    ["2026-12-27", "2027-01-03"],
  );

  assert.equal(isLoanDueTime("14:30"), true);
  assert.equal(isLoanDueTime("24:00"), false);
});

test("Loan schedule must reconcile", () => {
  const schedule = [
    { dueDate: "2026-12-10", amount: 50000 },
    { dueDate: "2027-01-10", amount: 50000 },
  ];

  assert.doesNotThrow(() =>
    validateLoanCreation(loan, schedule, "2026-12-27"),
  );

  assert.throws(() =>
    validateLoanCreation(
      loan,
      [
        schedule[0],
        { ...schedule[1], amount: 40000 },
      ],
      "2026-12-27",
    ),
  );

  assert.throws(() =>
    validateLoanCreation(
      loan,
      [schedule[1], schedule[0]],
      "2026-12-27",
    ),
  );
});

test("MFS loans accept lender-defined schedules", () => {
  const mfs = {
    ...loan,
    type: "mfs",
    providerName: "Test MFS",
    totalRepayable: 110000,
    interestAmount: 10000,
  };

  const schedule = [
    {
      dueDate: "2026-12-15",
      dueTime: "14:30",
      amount: 60000,
    },
    {
      dueDate: "2027-01-15",
      dueTime: "14:30",
      amount: 50000,
    },
  ];

  assert.doesNotThrow(() =>
    validateLoanCreation(mfs, schedule, "2026-12-27"),
  );

  assert.throws(() =>
    validateLoanCreation(
      { ...mfs, direction: "provided" },
      schedule,
      "2026-12-27",
    ),
  );
});

test("Bank loans accept their actual repayment schedules", () => {
  const bank = {
    ...loan,
    type: "bank",
    bankName: "Test Bank",
    loanProduct: "Personal loan",
    interestRateBps: 1000,
    interestAmount: 10000,
    chargesAmount: 2000,
    totalRepayable: 112000,
  };

  assert.doesNotThrow(() =>
    validateLoanCreation(
      bank,
      [
        { dueDate: "2026-12-15", amount: 56000 },
        { dueDate: "2027-01-15", amount: 56000 },
      ],
      "2026-12-27",
    ),
  );
});

test("Partial and early payments are accepted", () => {
  const item = installment(1, "2027-01-10", 10000);

  assert.equal(
    prepareLoanPayment(
      loan,
      item,
      { date: "2026-12-20", amount: 20000 },
      "2026-12-27",
    ),
    30000,
  );
});

test("Invalid payments and overpayments are rejected", () => {
  const item = installment(1, "2027-01-10", 40000);

  assert.throws(() =>
    prepareLoanPayment(
      loan,
      item,
      { date: "2026-12-20", amount: 20000 },
      "2026-12-27",
    ),
  );

  assert.throws(() =>
    prepareLoanPayment(
      loan,
      item,
      { date: "2027-01-01", amount: 10000 },
      "2026-12-27",
    ),
  );

  assert.throws(() =>
    prepareLoanPayment(
      loan,
      { ...item, ownerUserId: "user-2" },
      { date: "2026-12-20", amount: 10000 },
      "2026-12-27",
    ),
  );
});

test("Installment status respects dates and scheduled times", () => {
  const item = {
    ...installment(1, "2026-12-27"),
    dueTime: "10:00",
  };

  assert.equal(
    getInstallmentStatus(item, "2026-12-27", "09:00"),
    "pending",
  );

  assert.equal(
    getInstallmentStatus(item, "2026-12-27", "11:00"),
    "overdue",
  );

  assert.equal(
    getInstallmentStatus(
      { ...item, paidAmount: 50000 },
      "2026-12-27",
    ),
    "paid",
  );
});

test("Loan dashboard reconciles outstanding and overdue amounts", () => {
  const summary = summarizeLoanDashboard(
    [loan],
    [
      installment(1, "2026-12-10", 20000),
      installment(2, "2027-01-10"),
    ],
    "2026-12-27",
  );

  assert.equal(summary.outstandingReceived, 80000);
  assert.equal(summary.outstandingProvided, 0);
  assert.equal(summary.overdueReceived, 30000);
  assert.equal(summary.activeLoans.length, 1);
  assert.equal(
    summary.activeLoans[0].nextInstallment.sequence,
    1,
  );
});

test("Fully repaid loans move into completed history", () => {
  const summary = summarizeLoanDashboard(
    [loan],
    [
      installment(1, "2026-12-10", 50000),
      installment(2, "2027-01-10", 50000),
    ],
    "2026-12-27",
  );

  assert.equal(summary.outstandingReceived, 0);
  assert.equal(summary.activeLoans.length, 0);
  assert.equal(summary.completedLoans.length, 1);
});