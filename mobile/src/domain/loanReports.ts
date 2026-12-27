import type { LocalDate, Money } from "./models";
import type {
  Loan,
  LoanInstallment,
  LoanInstallmentStatus,
  LoanStatus,
} from "./loanModels";

export interface LoanSummary {
  readonly loan: Loan;
  readonly status: LoanStatus;
  readonly paidAmount: Money;
  readonly outstandingAmount: Money;
  readonly overdueAmount: Money;
  readonly nextInstallment?: LoanInstallment;
}

export interface LoanDashboardSummary {
  readonly outstandingReceived: Money;
  readonly outstandingProvided: Money;
  readonly overdueReceived: Money;
  readonly overdueProvided: Money;
  readonly activeLoans: readonly LoanSummary[];
  readonly completedLoans: readonly LoanSummary[];
}

export function installmentOutstanding(
  installment: LoanInstallment,
): Money {
  return installment.amount - installment.paidAmount;
}

export function getInstallmentStatus(
  installment: LoanInstallment,
  currentDate: LocalDate,
  currentTime?: string,
): LoanInstallmentStatus {
  if (installmentOutstanding(installment) === 0) {
    return "paid";
  }

  const overdue =
    installment.dueDate < currentDate ||
    (
      installment.dueDate === currentDate &&
      installment.dueTime !== undefined &&
      currentTime !== undefined &&
      installment.dueTime < currentTime
    );

  if (overdue) {
    return "overdue";
  }

  return installment.paidAmount > 0
    ? "partial"
    : "pending";
}

function compareDueDates(
  first: LoanInstallment,
  second: LoanInstallment,
): number {
  return (
    first.dueDate.localeCompare(second.dueDate) ||
    (first.dueTime ?? "23:59").localeCompare(
      second.dueTime ?? "23:59",
    ) ||
    first.sequence - second.sequence
  );
}

export function summarizeLoan(
  loan: Loan,
  installments: readonly LoanInstallment[],
  currentDate: LocalDate,
  currentTime?: string,
): LoanSummary {
  const items = installments.filter(
    (item) =>
      item.loanId === loan.id &&
      item.ownerUserId === loan.ownerUserId,
  );

  if (items.length !== loan.installmentCount) {
    throw new Error("Incomplete loan installment schedule.");
  }

  const scheduledTotal = items.reduce(
    (total, item) => total + item.amount,
    0,
  );

  if (scheduledTotal !== loan.totalRepayable) {
    throw new Error("Loan installment schedule does not reconcile.");
  }

  let paidAmount = 0;
  let overdueAmount = 0;

  for (const item of items) {
    if (
      !Number.isSafeInteger(item.amount) ||
      !Number.isSafeInteger(item.paidAmount) ||
      item.amount <= 0 ||
      item.paidAmount < 0 ||
      item.paidAmount > item.amount
    ) {
      throw new Error("Invalid installment balance.");
    }

    paidAmount += item.paidAmount;

    if (
      getInstallmentStatus(
        item,
        currentDate,
        currentTime,
      ) === "overdue"
    ) {
      overdueAmount += installmentOutstanding(item);
    }
  }

  const outstandingAmount =
    loan.totalRepayable - paidAmount;

  const unpaid = items
    .filter((item) => installmentOutstanding(item) > 0)
    .sort(compareDueDates);

  return {
    loan,
    status: outstandingAmount === 0
      ? "completed"
      : "active",
    paidAmount,
    outstandingAmount,
    overdueAmount,
    nextInstallment: unpaid[0],
  };
}

export function summarizeLoanDashboard(
  loans: readonly Loan[],
  installments: readonly LoanInstallment[],
  currentDate: LocalDate,
  currentTime?: string,
): LoanDashboardSummary {
  const summaries = loans.map((loan) =>
    summarizeLoan(
      loan,
      installments,
      currentDate,
      currentTime,
    ),
  );

  const activeLoans = summaries
    .filter((item) => item.status === "active")
    .sort((first, second) => {
      if (
        first.nextInstallment &&
        second.nextInstallment
      ) {
        return compareDueDates(
          first.nextInstallment,
          second.nextInstallment,
        );
      }

      return 0;
    });

  const completedLoans = summaries
    .filter((item) => item.status === "completed")
    .sort(
      (first, second) =>
        second.loan.createdAtMs -
        first.loan.createdAtMs,
    );

  let outstandingReceived = 0;
  let outstandingProvided = 0;
  let overdueReceived = 0;
  let overdueProvided = 0;

  for (const summary of activeLoans) {
    if (summary.loan.direction === "received") {
      outstandingReceived += summary.outstandingAmount;
      overdueReceived += summary.overdueAmount;
    } else {
      outstandingProvided += summary.outstandingAmount;
      overdueProvided += summary.overdueAmount;
    }
  }

  return {
    outstandingReceived,
    outstandingProvided,
    overdueReceived,
    overdueProvided,
    activeLoans,
    completedLoans,
  };
}