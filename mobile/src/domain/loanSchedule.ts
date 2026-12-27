import type { LocalDate } from "./models";
import type { LoanRepaymentFrequency } from "./loanModels";
import { isLocalDate } from "./dates";
import { MAX_LOAN_INSTALLMENTS } from "./loanCalculations";

function formatDate(date: Date): LocalDate {
  const value = date.toISOString().slice(0, 10);

  if (!isLocalDate(value)) {
    throw new Error("Invalid installment date.");
  }

  return value;
}

function addDays(
  date: LocalDate,
  days: number,
): LocalDate {
  const result = new Date(`${date}T00:00:00Z`);

  result.setUTCDate(result.getUTCDate() + days);

  return formatDate(result);
}

function addMonths(
  date: LocalDate,
  months: number,
): LocalDate {
  const result = new Date(`${date}T00:00:00Z`);
  const originalDay = result.getUTCDate();

  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);

  const lastDay = new Date(result.getTime());

  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);

  result.setUTCDate(
    Math.min(originalDay, lastDay.getUTCDate()),
  );

  return formatDate(result);
}

export function isLoanDueTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function generateLoanDueDates(
  firstDueDate: LocalDate,
  count: number,
  frequency: LoanRepaymentFrequency,
): LocalDate[] {
  if (!isLocalDate(firstDueDate)) {
    throw new Error("Invalid first installment date.");
  }

  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > MAX_LOAN_INSTALLMENTS
  ) {
    throw new Error("Invalid installment count.");
  }

  if (frequency === "once") {
    if (count !== 1) {
      throw new Error(
        "Single payment requires one installment.",
      );
    }

    return [firstDueDate];
  }

  if (frequency === "custom") {
    throw new Error(
      "Custom repayment dates must be entered manually.",
    );
  }

  return Array.from({ length: count }, (_, index) => {
    switch (frequency) {
      case "daily":
        return addDays(firstDueDate, index);

      case "weekly":
        return addDays(firstDueDate, index * 7);

      case "fortnightly":
        return addDays(firstDueDate, index * 14);

      case "monthly":
        return addMonths(firstDueDate, index);

      case "quarterly":
        return addMonths(firstDueDate, index * 3);
    }
  });
}