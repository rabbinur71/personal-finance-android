import type {
    FixedExpensePayment,
    Fund,
    LocalDate,
    Money,
    VariableExpense,
} from "./models";

import {
    isLocalDate,
    monthOf,
    weekRange,
} from "./dates";

import { sumMoney } from "./money";

export type ReportPeriod = "daily" | "weekly" | "monthly";

export interface ReportRange {
    readonly start: LocalDate;
    readonly end: LocalDate;
}

export interface VariableExpenseEntry {
    readonly id: string;
    readonly workspaceId: string;
    readonly date: LocalDate;
    readonly itemName: string;
    readonly amount: Money;
    readonly createdBy: string;
    readonly createdAtMs: number;
    readonly allocations: readonly VariableExpense[];
}

export function reportRange(
    period: ReportPeriod,
    date: LocalDate,
): ReportRange {
    if (!isLocalDate(date)) {
        throw new Error("Invalid report date.");
    }

    if (period === "daily") {
        return {
            start: date,
            end: date,
        };
    }

    if (period === "weekly") {
        return weekRange(date);
    }

    const month = monthOf(date);

    const end = new Date(`${month}-01T00:00:00Z`);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);

    return {
        start: `${month}-01`,
        end: end.toISOString().slice(0, 10),
    };
}

export function groupVariableExpenses(
    expenses: readonly VariableExpense[],
): VariableExpenseEntry[] {
    const groups = new Map<string, VariableExpense[]>();

    for (const expense of expenses) {
        const entryId = expense.entryId ?? expense.id;
        const key = `${expense.workspaceId}:${entryId}`;

        const existing = groups.get(key);

        if (existing) {
            existing.push(expense);
        } else {
            groups.set(key, [expense]);
        }
    }

    const entries: VariableExpenseEntry[] = [];

    for (const allocations of groups.values()) {
        const first = allocations[0];

        if (!first) continue;

        const fundIds = new Set<string>();

        for (const allocation of allocations) {
            if (
                allocation.workspaceId !== first.workspaceId ||
                allocation.date !== first.date ||
                allocation.itemName !== first.itemName ||
                allocation.createdBy !== first.createdBy ||
                allocation.createdAtMs !== first.createdAtMs ||
                fundIds.has(allocation.fundId)
            ) {
                throw new Error("Inconsistent expense allocations.");
            }

            fundIds.add(allocation.fundId);
        }

        entries.push({
            id: first.entryId ?? first.id,
            workspaceId: first.workspaceId,
            date: first.date,
            itemName: first.itemName,
            amount: sumMoney(
                allocations.map(
                    (allocation) => allocation.amount,
                ),
            ),
            createdBy: first.createdBy,
            createdAtMs: first.createdAtMs,
            allocations,
        });
    }

    return entries.sort(
        (a, b) =>
            b.date.localeCompare(a.date) ||
            b.createdAtMs - a.createdAtMs ||
            a.id.localeCompare(b.id),
    );
}

export function periodSummary(
    workspaceId: string,
    range: ReportRange,
    funds: readonly Fund[],
    variableExpenses: readonly VariableExpense[],
    fixedPayments: readonly FixedExpensePayment[],
) {
    if (
        !isLocalDate(range.start) ||
        !isLocalDate(range.end) ||
        range.start > range.end
    ) {
        throw new Error("Invalid report range.");
    }

    const workspaceFunds = funds.filter(
        (fund) => fund.workspaceId === workspaceId,
    );

    const workspaceExpenses = variableExpenses.filter(
        (expense) => expense.workspaceId === workspaceId,
    );

    const workspacePayments = fixedPayments.filter(
        (payment) => payment.workspaceId === workspaceId,
    );

    function inRange(date: LocalDate): boolean {
        return date >= range.start && date <= range.end;
    }

    const periodFunds = workspaceFunds.filter(
        (fund) => inRange(fund.date),
    );

    const periodExpenses = workspaceExpenses.filter(
        (expense) => inRange(expense.date),
    );

    const periodFixedPayments = workspacePayments
        .filter((payment) => inRange(payment.date))
        .sort(
            (a, b) =>
                b.date.localeCompare(a.date) ||
                b.createdAtMs - a.createdAtMs,
        );

    const expenseEntries =
        groupVariableExpenses(periodExpenses);

    const openingFunds = sumMoney(
        workspaceFunds
            .filter((fund) => fund.date < range.start)
            .map((fund) => fund.amount),
    );

    const openingSpent = sumMoney(
        workspaceExpenses
            .filter((expense) => expense.date < range.start)
            .map((expense) => expense.amount),
    );

    const openingBalance = openingFunds - openingSpent;

    const fundsAdded = sumMoney(
        periodFunds.map((fund) => fund.amount),
    );

    const variableSpent = sumMoney(
        expenseEntries.map((expense) => expense.amount),
    );

    const fixedSpent = sumMoney(
        periodFixedPayments.map(
            (payment) => payment.amount,
        ),
    );

    const totalSpent = sumMoney([
        variableSpent,
        fixedSpent,
    ]);

    const closingBalance =
        sumMoney([openingBalance, fundsAdded]) - variableSpent;

    return {
        range,
        openingBalance,
        fundsAdded,
        variableSpent,
        fixedSpent,
        totalSpent,
        closingBalance,
        expenseCount:
            expenseEntries.length + periodFixedPayments.length,
        funds: periodFunds,
        variableExpenses: expenseEntries,
        fixedPayments: periodFixedPayments,
    };
}