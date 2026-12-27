import type {
  FixedExpensePayment,
  Fund,
  LocalDate,
  MonthlyBudget,
  VariableExpense,
} from "./models";

import { fundBalance } from "./calculations";
import { isLocalDate, isMonthKey, monthOf } from "./dates";
import { isMoney, isPositiveMoney, sumMoney } from "./money";

export function validateBudget(
  budget: Pick<MonthlyBudget, "month" | "fixedItems" | "variableAmount">,
): void {
  if (!isMonthKey(budget.month)) {
    throw new Error("Invalid budget month.");
  }

  if (!isMoney(budget.variableAmount) || budget.variableAmount < 0) {
    throw new Error("Invalid variable budget amount.");
  }

  const ids = new Set<string>();

  for (const item of budget.fixedItems) {
    if (!item.id.trim() || !item.name.trim()) {
      throw new Error("Fixed expense item is incomplete.");
    }

    if (!isPositiveMoney(item.amount)) {
      throw new Error("Invalid fixed expense amount.");
    }

    if (ids.has(item.id)) {
      throw new Error("Duplicate fixed expense item.");
    }

    ids.add(item.id);
  }

  sumMoney([
    budget.variableAmount,
    ...budget.fixedItems.map((item) => item.amount),
  ]);
}

export function validateFund(
  fund: Pick<Fund, "date" | "amount">,
): void {
  if (!isLocalDate(fund.date)) {
    throw new Error("Invalid fund date.");
  }

  if (!isPositiveMoney(fund.amount)) {
    throw new Error("Fund amount must be greater than zero.");
  }
}

export function validateVariableExpense(
  expense: Pick<
    VariableExpense,
    "workspaceId" | "date" | "itemName" | "fundId" | "amount"
  >,
  fund: Fund,
): void {
  if (!isLocalDate(expense.date)) {
    throw new Error("Invalid expense date.");
  }

  if (!expense.itemName.trim()) {
    throw new Error("Expense item name is required.");
  }

  if (!isPositiveMoney(expense.amount)) {
    throw new Error("Expense amount must be greater than zero.");
  }

  if (
    expense.fundId !== fund.id ||
    expense.workspaceId !== fund.workspaceId
  ) {
    throw new Error("Invalid fund selection.");
  }

  if (expense.date < fund.date) {
    throw new Error("Expense date cannot precede the fund date.");
  }

  if (expense.amount > fundBalance(fund)) {
    throw new Error("Insufficient fund balance.");
  }
}

export function prepareFixedExpensePayment(
  budget: MonthlyBudget,
  fixedItemId: string,
  date: LocalDate,
  existingPayments: readonly FixedExpensePayment[],
) {
  if (!isLocalDate(date) || monthOf(date) < budget.month) {
    throw new Error("Payment date cannot precede the budget month.");
  }

  const item = budget.fixedItems.find(
    (candidate) => candidate.id === fixedItemId,
  );

  if (!item || !isPositiveMoney(item.amount)) {
    throw new Error("Invalid fixed expense item.");
  }

  const alreadyPaid = existingPayments.some(
    (payment) =>
      payment.workspaceId === budget.workspaceId &&
      payment.budgetMonth === budget.month &&
      payment.fixedItemId === fixedItemId,
  );

  if (alreadyPaid) {
    throw new Error("This fixed expense has already been paid.");
  }

  return {
    workspaceId: budget.workspaceId,
    budgetMonth: budget.month,
    fixedItemId: item.id,
    itemName: item.name,
    amount: item.amount,
    date,
  };
}