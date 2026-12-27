import type {
  FixedExpensePayment,
  Fund,
  Money,
  MonthlyBudget,
  VariableExpense,
} from "./models";

import { monthOf } from "./dates";
import { isMoney, isPositiveMoney, sumMoney } from "./money";

export function fundBalance(fund: Fund): Money {
  if (
    !isPositiveMoney(fund.amount) ||
    !isMoney(fund.spentAmount) ||
    fund.spentAmount < 0 ||
    fund.spentAmount > fund.amount
  ) {
    throw new RangeError("Invalid fund balance.");
  }

  return fund.amount - fund.spentAmount;
}

export function fixedBudgetTotal(budget: MonthlyBudget): Money {
  return sumMoney(budget.fixedItems.map((item) => item.amount));
}

export function budgetTotal(budget: MonthlyBudget): Money {
  return sumMoney([
    fixedBudgetTotal(budget),
    budget.variableAmount,
  ]);
}

export function monthlySummary(
  budget: MonthlyBudget,
  funds: readonly Fund[],
  variableExpenses: readonly VariableExpense[],
  fixedPayments: readonly FixedExpensePayment[],
) {
  const workspaceId = budget.workspaceId;
  const month = budget.month;

  const workspaceFunds = funds.filter(
    (fund) => fund.workspaceId === workspaceId,
  );

  const fixedBudget = fixedBudgetTotal(budget);
  const variableBudget = budget.variableAmount;
  const totalBudget = budgetTotal(budget);

  const paidFixed = sumMoney(
    fixedPayments
      .filter(
        (payment) =>
          payment.workspaceId === workspaceId &&
          payment.budgetMonth === month,
      )
      .map((payment) => payment.amount),
  );

  const variableSpent = sumMoney(
    variableExpenses
      .filter(
        (expense) =>
          expense.workspaceId === workspaceId &&
          monthOf(expense.date) === month,
      )
      .map((expense) => expense.amount),
  );

  const fundsAdded = sumMoney(
    workspaceFunds
      .filter((fund) => monthOf(fund.date) === month)
      .map((fund) => fund.amount),
  );

  const availableFundBalance = sumMoney(
    workspaceFunds.map(fundBalance),
  );

  const totalSpent = sumMoney([paidFixed, variableSpent]);

  return {
    month,
    fixedBudget,
    variableBudget,
    totalBudget,
    paidFixed,
    variableSpent,
    totalSpent,
    fundsAdded,
    availableFundBalance,
    pendingFixed: fixedBudget - paidFixed,
    remainingVariableBudget: variableBudget - variableSpent,
    remainingBudget: totalBudget - totalSpent,
    variableFundingGap: variableBudget - fundsAdded,
  };
}