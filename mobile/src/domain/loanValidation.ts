import type { LocalDate, Money } from "./models";
import type {
  BankLoan,
  CashLoan,
  Loan,
  LoanInstallment,
  LoanRecordMetadata,
  MfsLoan,
} from "./loanModels";
import { isLocalDate, today } from "./dates";
import {
  calculateCashRepayable,
  MAX_LOAN_INSTALLMENTS,
} from "./loanCalculations";
import { isLoanDueTime } from "./loanSchedule";

export type LoanDraft =
  | Omit<CashLoan, keyof LoanRecordMetadata>
  | Omit<MfsLoan, keyof LoanRecordMetadata>
  | Omit<BankLoan, keyof LoanRecordMetadata>;

export interface LoanInstallmentInput {
  readonly dueDate: LocalDate;
  readonly dueTime?: string;
  readonly amount: Money;
}

export interface LoanPaymentInput {
  readonly date: LocalDate;
  readonly amount: Money;
  readonly note?: string;
}

function requireMoney(
  value: Money,
  allowZero = false,
): void {
  if (
    !Number.isSafeInteger(value) ||
    value < (allowZero ? 0 : 1)
  ) {
    throw new Error("Invalid monetary amount.");
  }
}

function requireText(
  value: string,
  label: string,
  maxLength: number,
): void {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > maxLength
  ) {
    throw new Error(`Invalid ${label}.`);
  }
}

function optionalText(
  value: string | undefined,
  label: string,
  maxLength: number,
): void {
  if (value !== undefined) {
    requireText(value, label, maxLength);
  }
}

export function validateLoanCreation(
  loan: LoanDraft,
  installments: readonly LoanInstallmentInput[],
  currentDate: LocalDate = today(),
): void {
  if (
    !isLocalDate(loan.loanDate) ||
    loan.loanDate > currentDate
  ) {
    throw new Error("Invalid loan date.");
  }

  requireMoney(loan.principalAmount);
  requireMoney(loan.totalRepayable);

  if (loan.totalRepayable < loan.principalAmount) {
    throw new Error(
      "Repayable amount cannot be less than the principal.",
    );
  }

  if (
    !Number.isSafeInteger(loan.installmentCount) ||
    loan.installmentCount < 1 ||
    loan.installmentCount > MAX_LOAN_INSTALLMENTS ||
    installments.length !== loan.installmentCount
  ) {
    throw new Error("Invalid installment count.");
  }

  if (
    loan.repaymentFrequency === "once" &&
    loan.installmentCount !== 1
  ) {
    throw new Error("Single payment requires one installment.");
  }

  optionalText(loan.note, "loan note", 500);

  switch (loan.type) {
    case "cash":
      if (
        loan.direction !== "received" &&
        loan.direction !== "provided"
      ) {
        throw new Error("Invalid loan direction.");
      }

      requireText(loan.personName, "person name", 120);

      if (
        calculateCashRepayable(
          loan.principalAmount,
          loan.interest,
        ) !== loan.totalRepayable
      ) {
        throw new Error("Cash loan interest does not reconcile.");
      }

      break;

    case "mfs":
    case "bank": {
      if (loan.direction !== "received") {
        throw new Error(
          "Institutional loans must be received loans.",
        );
      }

      if (loan.type === "mfs") {
        requireText(loan.providerName, "provider name", 120);
      } else {
        requireText(loan.bankName, "bank name", 120);
        requireText(loan.loanProduct, "loan product", 120);

        if (
          loan.interestRateBps !== undefined &&
          (
            !Number.isSafeInteger(loan.interestRateBps) ||
            loan.interestRateBps < 0
          )
        ) {
          throw new Error("Invalid interest rate.");
        }

        if (
          loan.tenureMonths !== undefined &&
          (
            !Number.isSafeInteger(loan.tenureMonths) ||
            loan.tenureMonths < 1
          )
        ) {
          throw new Error("Invalid loan tenure.");
        }
      }

      optionalText(loan.loanReference, "loan reference", 100);

      const interest = loan.interestAmount ?? 0;
      const charges = loan.chargesAmount ?? 0;

      requireMoney(interest, true);
      requireMoney(charges, true);

      if (
        interest >
        loan.totalRepayable - loan.principalAmount - charges
      ) {
        throw new Error(
          "Interest and charges exceed the repayable amount.",
        );
      }

      break;
    }
  }

  let scheduledTotal = 0;
  let previousDate = loan.loanDate;

  for (const installment of installments) {
    requireMoney(installment.amount);

    if (
      !isLocalDate(installment.dueDate) ||
      installment.dueDate < previousDate
    ) {
      throw new Error("Invalid installment date sequence.");
    }

    if (
      installment.dueTime !== undefined &&
      !isLoanDueTime(installment.dueTime)
    ) {
      throw new Error("Invalid installment time.");
    }

    scheduledTotal += installment.amount;

    requireMoney(scheduledTotal);

    previousDate = installment.dueDate;
  }

  if (scheduledTotal !== loan.totalRepayable) {
    throw new Error(
      "Installments must equal the total repayable amount.",
    );
  }
}

export function prepareLoanPayment(
  loan: Loan,
  installment: LoanInstallment,
  payment: LoanPaymentInput,
  currentDate: LocalDate = today(),
): Money {
  if (
    installment.loanId !== loan.id ||
    installment.ownerUserId !== loan.ownerUserId
  ) {
    throw new Error("Installment does not belong to this loan.");
  }

  if (
    !isLocalDate(payment.date) ||
    payment.date < loan.loanDate ||
    payment.date > currentDate
  ) {
    throw new Error("Invalid payment date.");
  }

  requireMoney(payment.amount);
  requireMoney(installment.amount);
  requireMoney(installment.paidAmount, true);

  optionalText(payment.note, "payment note", 500);

  const remaining =
    installment.amount - installment.paidAmount;

  if (payment.amount > remaining) {
    throw new Error(
      "Payment exceeds the outstanding installment amount.",
    );
  }

  return installment.paidAmount + payment.amount;
}