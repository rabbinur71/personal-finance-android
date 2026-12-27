import type { LocalDate, Money } from "./models";

export type LoanType = "cash" | "mfs" | "bank";

export type LoanDirection = "received" | "provided";

export type LoanRepaymentFrequency =
  | "once"
  | "daily"
  | "weekly"
  | "fortnightly"
  | "monthly"
  | "quarterly"
  | "custom";

export type CashLoanInterest =
  | {
      readonly mode: "none";
    }
  | {
      readonly mode: "amount";
      readonly amount: Money;
    }
  | {
      readonly mode: "rate";
      readonly rateBps: number;
    };

export interface LoanRecordMetadata {
  readonly id: string;
  readonly ownerUserId: string;
  readonly createdAtMs: number;
}

export interface LoanBase extends LoanRecordMetadata {
  readonly loanDate: LocalDate;
  readonly principalAmount: Money;
  readonly totalRepayable: Money;
  readonly installmentCount: number;
  readonly repaymentFrequency: LoanRepaymentFrequency;
  readonly note?: string;
}

export interface CashLoan extends LoanBase {
  readonly type: "cash";
  readonly direction: LoanDirection;
  readonly personName: string;
  readonly interest: CashLoanInterest;
}

export interface MfsLoan extends LoanBase {
  readonly type: "mfs";
  readonly direction: "received";
  readonly providerName: string;
  readonly interestAmount?: Money;
  readonly chargesAmount?: Money;
  readonly loanReference?: string;
}

export interface BankLoan extends LoanBase {
  readonly type: "bank";
  readonly direction: "received";
  readonly bankName: string;
  readonly loanProduct: string;
  readonly loanReference?: string;
  readonly interestRateBps?: number;
  readonly interestAmount?: Money;
  readonly chargesAmount?: Money;
  readonly tenureMonths?: number;
}

export type Loan = CashLoan | MfsLoan | BankLoan;

export interface LoanInstallment extends LoanRecordMetadata {
  readonly loanId: string;
  readonly sequence: number;
  readonly dueDate: LocalDate;
  readonly dueTime?: string; // HH:mm, Asia/Dhaka
  readonly amount: Money;
  readonly paidAmount: Money;
}

export interface LoanPayment extends LoanRecordMetadata {
  readonly loanId: string;
  readonly installmentId: string;
  readonly date: LocalDate;
  readonly amount: Money;
  readonly note?: string;
}

export type LoanStatus = "active" | "completed";

export type LoanInstallmentStatus =
  | "pending"
  | "partial"
  | "overdue"
  | "paid";