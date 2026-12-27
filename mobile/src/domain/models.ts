export type Money = number;
export type LocalDate = string; // YYYY-MM-DD
export type MonthKey = string; // YYYY-MM

export type MemberRole = "owner" | "member";

export interface Workspace {
  readonly id: string;
  readonly name: string;
  readonly ownerUserId: string;
  readonly currency: "BDT";
  readonly timeZone: "Asia/Dhaka";
}

export interface WorkspaceMember {
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: MemberRole;
}

export interface RecordMetadata {
  readonly id: string;
  readonly workspaceId: string;
  readonly createdBy: string;
  readonly createdAtMs: number;
}

export interface FixedBudgetItem {
  readonly id: string;
  readonly name: string;
  readonly amount: Money;
}

export interface MonthlyBudget extends RecordMetadata {
  readonly month: MonthKey;
  readonly fixedItems: readonly FixedBudgetItem[];
  readonly variableAmount: Money;
}

export interface Fund extends RecordMetadata {
  readonly date: LocalDate;
  readonly label?: string;
  readonly amount: Money;
  readonly spentAmount: Money;
}

export interface VariableExpense extends RecordMetadata {
  readonly entryId?: string;
  readonly date: LocalDate;
  readonly itemName: string;
  readonly fundId: string;
  readonly amount: Money;
}

export interface FixedExpensePayment extends RecordMetadata {
  readonly date: LocalDate;
  readonly budgetMonth: MonthKey;
  readonly fixedItemId: string;
  readonly itemName: string;
  readonly amount: Money;
}

export type Expense = VariableExpense | FixedExpensePayment;