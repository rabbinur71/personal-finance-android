import type { Money } from "./models";
import type { CashLoanInterest } from "./loanModels";

export const MAX_LOAN_INSTALLMENTS = 480;

function requireMoney(value: Money, allowZero = false): void {
  if (
    !Number.isSafeInteger(value) ||
    value < (allowZero ? 0 : 1)
  ) {
    throw new Error("Invalid monetary amount.");
  }
}

function requireInstallmentCount(count: number): void {
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > MAX_LOAN_INSTALLMENTS
  ) {
    throw new Error("Invalid installment count.");
  }
}

export function calculateCashInterest(
  principal: Money,
  interest: CashLoanInterest,
): Money {
  requireMoney(principal);

  switch (interest.mode) {
    case "none":
      return 0;

    case "amount":
      requireMoney(interest.amount, true);
      return interest.amount;

    case "rate": {
      if (
        !Number.isSafeInteger(interest.rateBps) ||
        interest.rateBps < 0
      ) {
        throw new Error("Invalid interest rate.");
      }

      const roundedInterest =
        (BigInt(principal) * BigInt(interest.rateBps) +
          BigInt(5000)) /
        BigInt(10000);

      const amount = Number(roundedInterest);

      requireMoney(amount, true);

      return amount;
    }
  }
}

export function calculateCashRepayable(
  principal: Money,
  interest: CashLoanInterest,
): Money {
  const total =
    principal + calculateCashInterest(principal, interest);

  requireMoney(total);

  return total;
}

export function distributeInstallments(
  total: Money,
  count: number,
): Money[] {
  requireMoney(total);
  requireInstallmentCount(count);

  if (total < count) {
    throw new Error(
      "The amount is too small for the selected installments.",
    );
  }

  const base = Math.floor(total / count);
  const remainder = total % count;

  return Array.from(
    { length: count },
    (_, index) => base + (index < remainder ? 1 : 0),
  );
}

export function redistributeCashInstallments(
  total: Money,
  count: number,
  changedIndex: number,
  changedAmount: Money,
): Money[] {
  requireMoney(total);
  requireMoney(changedAmount);
  requireInstallmentCount(count);

  if (
    !Number.isInteger(changedIndex) ||
    changedIndex < 0 ||
    changedIndex >= count
  ) {
    throw new Error("Invalid installment selection.");
  }

  if (count === 1) {
    if (changedAmount !== total) {
      throw new Error(
        "The installment must equal the total repayable amount.",
      );
    }

    return [total];
  }

  const remaining = total - changedAmount;

  if (remaining < count - 1) {
    throw new Error(
      "Insufficient amount for the remaining installments.",
    );
  }

  const amounts = distributeInstallments(
    remaining,
    count - 1,
  );

  amounts.splice(changedIndex, 0, changedAmount);

  return amounts;
}