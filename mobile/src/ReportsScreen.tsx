import { useEffect, useState } from "react";

import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import type {
    FixedExpensePayment,
    Fund,
    Money,
    VariableExpense,
} from "./domain/models";

import {
    monthOf,
    today,
} from "./domain/dates";

import { formatMoney, sumMoney } from "./domain/money";
import { monthlySummary } from "./domain/calculations";

import {
    periodSummary,
    reportRange,
    type ReportPeriod,
} from "./domain/reports";

import {
    subscribeToBudget,
    type BudgetSnapshot,
} from "./budgets";

import { subscribeToFunds } from "./funds";
import { subscribeToVariableExpenses } from "./variableExpenses";
import { subscribeToFixedPayments } from "./fixedPayments";

import type { MemberRecord, LiveState } from "./workspace";
import DateField from "./DateField";
import { useAppTheme } from "./theme";

function displayDate(date: string): string {
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
}

function displayMonth(month: string): string {
    return new Intl.DateTimeFormat("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(`${month}-01T00:00:00Z`));
}

function ReportLine({
    label,
    amount,
    emphasis = false,
}: {
    label: string;
    amount: Money;
    emphasis?: boolean;
}) {
    const theme = useAppTheme();

    return (
        <View style={styles.amountRow}>
            <Text
                style={[
                    styles.rowLabel,
                    {
                        color: emphasis
                            ? theme.text
                            : theme.secondaryText,
                        fontWeight: emphasis ? "600" : "400",
                    },
                ]}
            >
                {label}
            </Text>

            <Text
                style={[
                    styles.rowAmount,
                    {
                        color: emphasis
                            ? theme.primary
                            : theme.text,
                        fontWeight: emphasis ? "600" : "400",
                    },
                ]}
            >
                {formatMoney(amount)}
            </Text>
        </View>
    );
}

export default function ReportsScreen({
    membership,
}: {
    membership: MemberRecord;
}) {
    const theme = useAppTheme();

    const [period, setPeriod] =
        useState<ReportPeriod>("monthly");

    const [date, setDate] = useState(today());
    const [retry, setRetry] = useState(0);

    const [fundState, setFundState] = useState<
        LiveState<readonly Fund[]>
    >({ status: "checking" });

    const [expenseState, setExpenseState] = useState<
        LiveState<readonly VariableExpense[]>
    >({ status: "checking" });

    const [paymentState, setPaymentState] = useState<
        LiveState<readonly FixedExpensePayment[]>
    >({ status: "checking" });

    const [budgetState, setBudgetState] = useState<{
        month: string;
        state: LiveState<BudgetSnapshot | null>;
    }>({
        month: "",
        state: { status: "checking" },
    });

    const month = monthOf(date);
    const range = reportRange(period, date);

    const periods: {
        id: ReportPeriod;
        label: string;
    }[] = [
        { id: "daily", label: "Daily" },
        { id: "weekly", label: "Weekly" },
        { id: "monthly", label: "Monthly" },
    ];

    useEffect(() => {
        let active = true;

        const stopFunds = subscribeToFunds(
            membership.workspaceId,
            (nextState) => {
                if (active) setFundState(nextState);
            },
        );

        const stopExpenses = subscribeToVariableExpenses(
            membership.workspaceId,
            (nextState) => {
                if (active) setExpenseState(nextState);
            },
        );

        const stopPayments = subscribeToFixedPayments(
            membership.workspaceId,
            null,
            (nextState) => {
                if (active) setPaymentState(nextState);
            },
        );

        return () => {
            active = false;
            stopFunds();
            stopExpenses();
            stopPayments();
        };
    }, [membership.workspaceId, retry]);

    useEffect(() => {
        if (period !== "monthly") return;

        let active = true;

        setBudgetState({
            month,
            state: { status: "checking" },
        });

        const unsubscribe = subscribeToBudget(
            membership.workspaceId,
            month,
            (nextState) => {
                if (active) {
                    setBudgetState({
                        month,
                        state: nextState,
                    });
                }
            },
        );

        return () => {
            active = false;
            unsubscribe();
        };
    }, [
        membership.workspaceId,
        period,
        month,
        retry,
    ]);

    const funds =
        fundState.status === "ready"
            ? fundState.data
            : [];

    const expenses =
        expenseState.status === "ready"
            ? expenseState.data
            : [];

    const fixedPayments =
        paymentState.status === "ready"
            ? paymentState.data
            : [];

    const fundById = new Map(
        funds.map((fund) => [fund.id, fund]),
    );

    const dataReady =
        fundState.status === "ready" &&
        expenseState.status === "ready" &&
        paymentState.status === "ready";

    let report: ReturnType<typeof periodSummary> | null = null;

    let budgetReport:
        ReturnType<typeof monthlySummary> | null = null;

    let consistent = false;
    let calculationError = false;

    if (dataReady) {
        try {
            const allocatedByFund = new Map<string, number[]>();

            consistent = expenses.every(
                (expense) => fundById.has(expense.fundId),
            );

            for (const expense of expenses) {
                const amounts =
                    allocatedByFund.get(expense.fundId) ?? [];

                amounts.push(expense.amount);

                allocatedByFund.set(
                    expense.fundId,
                    amounts,
                );
            }

            consistent =
                consistent &&
                funds.every(
                    (fund) =>
                        sumMoney(
                            allocatedByFund.get(fund.id) ?? [],
                        ) === fund.spentAmount,
                );

            if (consistent) {
                report = periodSummary(
                    membership.workspaceId,
                    range,
                    funds,
                    expenses,
                    fixedPayments,
                );

                if (
                    period === "monthly" &&
                    budgetState.month === month &&
                    budgetState.state.status === "ready" &&
                    budgetState.state.data !== null
                ) {
                    const budget =
                        budgetState.state.data.budget;

                    const paidItems = fixedPayments.filter(
                        (payment) => payment.budgetMonth === month,
                    );

                    const budgetConsistent = paidItems.every(
                        (payment) =>
                            budget.fixedItems.some(
                                (item) =>
                                    item.id === payment.fixedItemId &&
                                    item.name === payment.itemName &&
                                    item.amount === payment.amount,
                            ),
                    );

                    if (budgetConsistent) {
                        budgetReport = monthlySummary(
                            budget,
                            funds,
                            expenses,
                            fixedPayments,
                        );
                    }
                }
            }
        } catch {
            calculationError = true;
        }
    }

    const retrievalError =
        fundState.status === "error" ||
        expenseState.status === "error" ||
        paymentState.status === "error";

    const checking =
        !retrievalError &&
        !calculationError &&
        (!dataReady || !consistent);

    const expenseEntries = report
        ? [
            ...report.variableExpenses.map((expense) => ({
                id: `variable_${expense.id}`,
                name: expense.itemName,
                date: expense.date,
                amount: expense.amount,
                createdAtMs: expense.createdAtMs,
                detail: "Variable expense",
                allocations: expense.allocations.map(
                    (allocation) => {
                        const fund = fundById.get(allocation.fundId);

                        return {
                            id: allocation.id,
                            label: fund
                                ? `${fund.label || "Fund"} · ${displayDate(fund.date)}`
                                : "Fund",
                            amount: allocation.amount,
                        };
                    },
                ),
            })),

            ...report.fixedPayments.map((payment) => ({
                id: `fixed_${payment.id}`,
                name: payment.itemName,
                date: payment.date,
                amount: payment.amount,
                createdAtMs: payment.createdAtMs,
                detail:
                    `Fixed expense · ${displayMonth(payment.budgetMonth)} budget`,
                allocations: [],
            })),
        ].sort(
            (a, b) =>
                b.date.localeCompare(a.date) ||
                b.createdAtMs - a.createdAtMs,
        )
        : [];

    function refresh() {
        setFundState({ status: "checking" });
        setExpenseState({ status: "checking" });
        setPaymentState({ status: "checking" });

        setBudgetState({
            month,
            state: { status: "checking" },
        });

        setRetry((value) => value + 1);
    }

    const cardStyle = [
        styles.card,
        { backgroundColor: theme.surface },
    ];

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.container}
        >
            <Text style={[styles.heading, { color: theme.text }]}>
                Reports
            </Text>

            <View
                style={[
                    styles.periodControl,
                    { borderColor: theme.outline },
                ]}
            >
                {periods.map((item) => {
                    const selected = period === item.id;

                    return (
                        <Pressable
                            key={item.id}
                            accessibilityRole="tab"
                            accessibilityState={{ selected }}
                            onPress={() => setPeriod(item.id)}
                            style={[
                                styles.periodButton,
                                {
                                    backgroundColor: selected
                                        ? theme.primaryContainer
                                        : "transparent",
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.periodLabel,
                                    {
                                        color: selected
                                            ? theme.onPrimaryContainer
                                            : theme.secondaryText,
                                    },
                                ]}
                            >
                                {item.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            <DateField
                label="Report date"
                value={date}
                onChange={setDate}
                maximumDate={today()}
            />

            <Text
                style={[
                    styles.rangeLabel,
                    { color: theme.secondaryText },
                ]}
            >
                {range.start === range.end
                    ? displayDate(range.start)
                    : `${displayDate(range.start)} – ${displayDate(range.end)}`}
            </Text>

            {checking && (
                <View style={styles.syncStatus}>
                    <ActivityIndicator
                        size="small"
                        color={theme.primary}
                    />

                    <Text style={{ color: theme.secondaryText }}>
                        Loading confirmed report data...
                    </Text>
                </View>
            )}

            {(retrievalError || calculationError) && (
                <Text
                    style={[
                        styles.detail,
                        { color: theme.error },
                    ]}
                >
                    Unable to prepare the financial report.
                </Text>
            )}

            {(retrievalError ||
                calculationError ||
                (dataReady && !consistent)) && (
                    <Pressable
                        accessibilityRole="button"
                        onPress={refresh}
                        style={styles.link}
                    >
                        <Text style={{ color: theme.primary }}>
                            Try again
                        </Text>
                    </Pressable>
                )}

            {report && (
                <>
                    <View
                        style={[
                            styles.summaryCard,
                            {
                                backgroundColor:
                                    theme.primaryContainer,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.rowLabel,
                                {
                                    color: theme.onPrimaryContainer,
                                },
                            ]}
                        >
                            Actual expenses
                        </Text>

                        <Text
                            style={[
                                styles.summaryAmount,
                                {
                                    color: theme.onPrimaryContainer,
                                },
                            ]}
                        >
                            {formatMoney(report.totalSpent)}
                        </Text>

                        <Text
                            style={{
                                color: theme.onPrimaryContainer,
                                fontSize: 12,
                            }}
                        >
                            {report.expenseCount}
                            {" "}
                            {report.expenseCount === 1
                                ? "expense"
                                : "expenses"}
                        </Text>
                    </View>

                    <View style={cardStyle}>
                        <ReportLine
                            label="Fixed expenses paid"
                            amount={report.fixedSpent}
                        />

                        <ReportLine
                            label="Variable expenses"
                            amount={report.variableSpent}
                        />
                    </View>

                    <Text
                        style={[
                            styles.section,
                            { color: theme.text },
                        ]}
                    >
                        Variable expense funds
                    </Text>

                    <View style={cardStyle}>
                        <ReportLine
                            label="Opening balance"
                            amount={report.openingBalance}
                        />

                        <ReportLine
                            label="Funds added"
                            amount={report.fundsAdded}
                        />

                        <ReportLine
                            label="Variable expenses"
                            amount={report.variableSpent}
                        />

                        <ReportLine
                            label="Closing balance"
                            amount={report.closingBalance}
                            emphasis
                        />
                    </View>

                    {period === "monthly" && (
                        <>
                            <Text
                                style={[
                                    styles.section,
                                    { color: theme.text },
                                ]}
                            >
                                Monthly budget
                            </Text>

                            {budgetReport ? (
                                <View style={cardStyle}>
                                    <ReportLine
                                        label="Total budget"
                                        amount={budgetReport.totalBudget}
                                        emphasis
                                    />

                                    <View
                                        style={[
                                            styles.separator,
                                            {
                                                backgroundColor:
                                                    theme.outline,
                                            },
                                        ]}
                                    />

                                    <ReportLine
                                        label="Fixed expense budget"
                                        amount={budgetReport.fixedBudget}
                                    />

                                    <ReportLine
                                        label="Paid against fixed budget"
                                        amount={budgetReport.paidFixed}
                                    />

                                    <ReportLine
                                        label="Pending fixed expenses"
                                        amount={budgetReport.pendingFixed}
                                    />

                                    <View
                                        style={[
                                            styles.separator,
                                            {
                                                backgroundColor:
                                                    theme.outline,
                                            },
                                        ]}
                                    />

                                    <ReportLine
                                        label="Variable expense budget"
                                        amount={budgetReport.variableBudget}
                                    />

                                    <ReportLine
                                        label="Variable expenses"
                                        amount={budgetReport.variableSpent}
                                    />

                                    <ReportLine
                                        label="Variable budget remaining"
                                        amount={
                                            budgetReport.remainingVariableBudget
                                        }
                                    />

                                    <ReportLine
                                        label={
                                            budgetReport.variableFundingGap >= 0
                                                ? "Variable budget not funded this month"
                                                : "Funds added above variable budget"
                                        }
                                        amount={Math.abs(
                                            budgetReport.variableFundingGap,
                                        )}
                                    />

                                    <View
                                        style={[
                                            styles.separator,
                                            {
                                                backgroundColor:
                                                    theme.outline,
                                            },
                                        ]}
                                    />

                                    <ReportLine
                                        label="Total budget remaining"
                                        amount={budgetReport.remainingBudget}
                                        emphasis
                                    />
                                </View>
                            ) : budgetState.month === month &&
                                budgetState.state.status === "ready" &&
                                budgetState.state.data === null ? (
                                <Text
                                    style={[
                                        styles.detail,
                                        { color: theme.secondaryText },
                                    ]}
                                >
                                    No budget prepared for this month.
                                </Text>
                            ) : budgetState.month === month &&
                                budgetState.state.status === "error" ? (
                                <Pressable
                                    accessibilityRole="button"
                                    onPress={refresh}
                                    style={styles.link}
                                >
                                    <Text style={{ color: theme.error }}>
                                        Unable to load budget. Try again.
                                    </Text>
                                </Pressable>
                            ) : (
                                <View style={styles.syncStatus}>
                                    <ActivityIndicator
                                        size="small"
                                        color={theme.primary}
                                    />

                                    <Text
                                        style={{
                                            color: theme.secondaryText,
                                        }}
                                    >
                                        Checking budget...
                                    </Text>
                                </View>
                            )}
                        </>
                    )}

                    <Text
                        style={[
                            styles.section,
                            { color: theme.text },
                        ]}
                    >
                        Funds added
                    </Text>

                    <View style={cardStyle}>
                        {report.funds.length === 0 && (
                            <Text
                                style={[
                                    styles.detail,
                                    { color: theme.secondaryText },
                                ]}
                            >
                                No funds added in this period.
                            </Text>
                        )}

                        {report.funds.map((fund) => (
                            <View
                                key={fund.id}
                                style={styles.entryRow}
                            >
                                <View style={{ flex: 1 }}>
                                    <Text
                                        style={[
                                            styles.entryName,
                                            { color: theme.text },
                                        ]}
                                    >
                                        {fund.label || "Fund"}
                                    </Text>

                                    <Text
                                        style={[
                                            styles.detail,
                                            { color: theme.secondaryText },
                                        ]}
                                    >
                                        {displayDate(fund.date)}
                                    </Text>
                                </View>

                                <Text
                                    style={[
                                        styles.rowAmount,
                                        { color: theme.text },
                                    ]}
                                >
                                    {formatMoney(fund.amount)}
                                </Text>
                            </View>
                        ))}
                    </View>

                    <Text
                        style={[
                            styles.section,
                            { color: theme.text },
                        ]}
                    >
                        Expense history
                    </Text>

                    <View style={cardStyle}>
                        {expenseEntries.length === 0 && (
                            <Text
                                style={[
                                    styles.detail,
                                    { color: theme.secondaryText },
                                ]}
                            >
                                No expenses recorded in this period.
                            </Text>
                        )}

                        {expenseEntries.map((entry, index) => (
                            <View key={entry.id}>
                                {index > 0 && (
                                    <View
                                        style={[
                                            styles.separator,
                                            {
                                                backgroundColor:
                                                    theme.outline,
                                            },
                                        ]}
                                    />
                                )}

                                <View style={styles.entryRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text
                                            style={[
                                                styles.entryName,
                                                { color: theme.text },
                                            ]}
                                        >
                                            {entry.name}
                                        </Text>

                                        <Text
                                            style={[
                                                styles.detail,
                                                {
                                                    color:
                                                        theme.secondaryText,
                                                },
                                            ]}
                                        >
                                            {displayDate(entry.date)}
                                            {" · "}
                                            {entry.detail}
                                        </Text>
                                    </View>

                                    <Text
                                        style={[
                                            styles.rowAmount,
                                            { color: theme.text },
                                        ]}
                                    >
                                        {formatMoney(entry.amount)}
                                    </Text>
                                </View>

                                {entry.allocations.map((allocation) => (
                                    <View
                                        key={allocation.id}
                                        style={styles.allocationRow}
                                    >
                                        <Text
                                            style={[
                                                styles.detail,
                                                {
                                                    color:
                                                        theme.secondaryText,
                                                    flex: 1,
                                                },
                                            ]}
                                        >
                                            {allocation.label}
                                        </Text>

                                        <Text
                                            style={[
                                                styles.detail,
                                                { color: theme.secondaryText },
                                            ]}
                                        >
                                            {formatMoney(allocation.amount)}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ))}
                    </View>
                </>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 20,
        paddingBottom: 32,
    },
    heading: {
        fontSize: 28,
        fontWeight: "500",
        marginBottom: 20,
    },
    periodControl: {
        flexDirection: "row",
        borderWidth: 1,
        borderRadius: 24,
        padding: 3,
        marginBottom: 20,
    },
    periodButton: {
        flex: 1,
        minHeight: 42,
        borderRadius: 21,
        alignItems: "center",
        justifyContent: "center",
    },
    periodLabel: {
        fontSize: 13,
        fontWeight: "500",
    },
    rangeLabel: {
        fontSize: 13,
        textAlign: "center",
        marginBottom: 20,
    },
    summaryCard: {
        padding: 18,
        borderRadius: 20,
        marginBottom: 10,
    },
    summaryAmount: {
        fontSize: 26,
        fontWeight: "600",
        marginVertical: 6,
    },
    card: {
        padding: 14,
        borderRadius: 16,
    },
    section: {
        fontSize: 18,
        fontWeight: "500",
        marginTop: 24,
        marginBottom: 12,
    },
    amountRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 7,
    },
    rowLabel: {
        flex: 1,
        fontSize: 13,
    },
    rowAmount: {
        fontSize: 14,
        fontVariant: ["tabular-nums"],
    },
    entryRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 8,
    },
    entryName: {
        fontSize: 14,
        fontWeight: "500",
    },
    detail: {
        fontSize: 12,
        marginTop: 3,
    },
    allocationRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingLeft: 12,
        paddingBottom: 6,
    },
    separator: {
        height: StyleSheet.hairlineWidth,
        marginVertical: 6,
        opacity: 0.5,
    },
    syncStatus: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        paddingVertical: 16,
    },
    link: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
    },
});