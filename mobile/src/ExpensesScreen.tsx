import { useEffect, useState } from "react";

import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";

import type {
    Fund,
    VariableExpense,
} from "./domain/models";

import { today } from "./domain/dates";
import { fundBalance } from "./domain/calculations";
import { formatMoney, parseMoney, sumMoney } from "./domain/money";

import {
    createFund,
    subscribeToFunds,
} from "./funds";

import {
    createAllocatedVariableExpense,
    subscribeToVariableExpenses,
} from "./variableExpenses";

import type { MemberRecord, LiveState } from "./workspace";

import DateField from "./DateField";
import { useAppTheme } from "./theme";

type EntryMode = "fund" | "expense" | null;

function displayDate(date: string): string {
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
}

export default function ExpensesScreen({
    membership,
}: {
    membership: MemberRecord;
}) {
    const theme = useAppTheme();

    const [fundState, setFundState] = useState<
        LiveState<readonly Fund[]>
    >({ status: "checking" });

    const [expenseState, setExpenseState] = useState<
        LiveState<readonly VariableExpense[]>
    >({ status: "checking" });

    const [funds, setFunds] = useState<readonly Fund[]>([]);
    const [expenses, setExpenses] = useState<
        readonly VariableExpense[]
    >([]);

    const [mode, setMode] = useState<EntryMode>(null);
    const [date, setDate] = useState(today());
    const [name, setName] = useState("");
    const [amount, setAmount] = useState("");
    const [fundIds, setFundIds] = useState<string[]>([]);

    const [allocationOverrides, setAllocationOverrides] =
        useState<Record<string, string>>({});
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        let active = true;

        const stopFunds = subscribeToFunds(
            membership.workspaceId,
            (nextState) => {
                if (!active) return;

                setFundState(nextState);

                if (nextState.status === "ready") {
                    setFunds(nextState.data);
                } else if (nextState.status === "error") {
                    setFunds([]);
                }
            },
        );

        const stopExpenses = subscribeToVariableExpenses(
            membership.workspaceId,
            (nextState) => {
                if (!active) return;

                setExpenseState(nextState);

                if (nextState.status === "ready") {
                    setExpenses(nextState.data);
                } else if (nextState.status === "error") {
                    setExpenses([]);
                }
            },
        );

        return () => {
            active = false;
            stopFunds();
            stopExpenses();
        };
    }, [membership.workspaceId, retry]);

    const fundsReady = fundState.status === "ready";

    const eligibleFunds = funds.filter(
        (fund) =>
            fundBalance(fund) > 0 &&
            fund.date <= date,
    );

    const selectedFunds = eligibleFunds
        .filter((fund) => fundIds.includes(fund.id))
        .sort(
            (a, b) =>
                a.date.localeCompare(b.date) ||
                a.createdAtMs - b.createdAtMs ||
                a.id.localeCompare(b.id),
        );

    const requestedAmount = parseMoney(amount);

    let manualTotal = 0;
    let manualValid = true;

    try {
        const manualAmounts: number[] = [];

        for (const fund of selectedFunds) {
            const override = allocationOverrides[fund.id];

            if (override === undefined) continue;

            const parsed = parseMoney(override);

            if (
                parsed === null ||
                parsed < 0 ||
                parsed > fundBalance(fund)
            ) {
                manualValid = false;
            } else {
                manualAmounts.push(parsed);
            }
        }

        manualTotal = sumMoney(manualAmounts);
    } catch {
        manualValid = false;
    }

    let remaining = Math.max(
        0,
        (requestedAmount ?? 0) - manualTotal,
    );

    const allocationRows = selectedFunds.map((fund) => {
        const override = allocationOverrides[fund.id];

        if (override !== undefined) {
            return {
                fund,
                text: override,
                amount: parseMoney(override),
            };
        }

        const allocated = Math.min(
            remaining,
            fundBalance(fund),
        );

        remaining -= allocated;

        return {
            fund,
            text: `${Math.floor(allocated / 100)}.${String(
                allocated % 100,
            ).padStart(2, "0")}`,
            amount: allocated,
        };
    });

    let allocatedTotal: number | null = null;

    try {
        allocatedTotal = sumMoney(
            allocationRows.map((row) => row.amount ?? 0),
        );
    } catch {
        allocatedTotal = null;
    }

    const allocationValid =
        manualValid &&
        requestedAmount !== null &&
        requestedAmount > 0 &&
        selectedFunds.length > 0 &&
        allocatedTotal === requestedAmount &&
        allocationRows.every(
            (row) =>
                row.amount !== null &&
                row.amount >= 0 &&
                row.amount <= fundBalance(row.fund),
        );

    function toggleFund(id: string) {
        if (busy || !fundsReady) return;

        const current = selectedFunds.map((fund) => fund.id);

        if (current.includes(id)) {
            setFundIds(
                current.filter((fund) => fund !== id),
            );
        } else {
            if (current.length >= 3) {
                setError(
                    "You can select up to three funds per expense.",
                );
                return;
            }

            setFundIds([...current, id]);
        }

        setAllocationOverrides({});
        setError("");
    }

    const expensesByFund = new Map<string, VariableExpense[]>();

    for (const expense of expenses) {
        const existing = expensesByFund.get(expense.fundId);

        if (existing) {
            existing.push(expense);
        } else {
            expensesByFund.set(expense.fundId, [expense]);
        }
    }

    let availableBalance = "—";
    let historyConsistent = false;

    try {
        availableBalance = formatMoney(
            sumMoney(funds.map((fund) => fundBalance(fund))),
        );

        historyConsistent =
            fundState.status === "ready" &&
            expenseState.status === "ready" &&
            expenses.every(
                (expense) =>
                    funds.some(
                        (fund) => fund.id === expense.fundId,
                    ),
            ) &&
            funds.every(
                (fund) =>
                    sumMoney(
                        (expensesByFund.get(fund.id) ?? []).map(
                            (expense) => expense.amount,
                        ),
                    ) === fund.spentAmount,
            );
    } catch {
        historyConsistent = false;
    }

    const checking =
        fundState.status === "checking" ||
        expenseState.status === "checking";

    const inconsistent =
        fundState.status === "ready" &&
        expenseState.status === "ready" &&
        !historyConsistent;

    const canSave =
        !busy &&
        fundsReady &&
        (
            mode === "fund" ||
            (mode === "expense" && allocationValid)
        );

    function resetEntry(nextMode: EntryMode) {
        if (busy) return;

        setMode(nextMode);
        setDate(today());
        setName("");
        setAmount("");
        setFundIds([]);
        setAllocationOverrides({});
        setDropdownOpen(false);
        setError("");
    }

    function refresh() {
        if (busy) return;

        setFundState({ status: "checking" });
        setExpenseState({ status: "checking" });
        setRetry((current) => current + 1);
    }

    async function save() {
        if (!canSave) return;

        setError("");

        const parsedAmount = parseMoney(amount);

        if (parsedAmount === null || parsedAmount <= 0) {
            setError("Enter an amount greater than zero.");
            return;
        }

        if (mode === "expense") {
            if (!name.trim()) {
                setError("Enter the expense item name.");
                return;
            }

            if (!allocationValid) {
                setError(
                    "The selected fund allocations do not cover the expense amount.",
                );
                return;
            }
        }

        setBusy(true);

        try {
            if (mode === "fund") {
                await createFund(
                    membership.workspaceId,
                    date,
                    parsedAmount,
                    name,
                );
            } else if (mode === "expense") {
                const allocations = allocationRows.flatMap(
                    (row) =>
                        row.amount !== null && row.amount > 0
                            ? [
                                {
                                    fundId: row.fund.id,
                                    amount: row.amount,
                                },
                            ]
                            : [],
                );

                await createAllocatedVariableExpense(
                    membership.workspaceId,
                    date,
                    name,
                    parsedAmount,
                    allocations,
                );
            }

            setMode(null);
            setName("");
            setAmount("");
            setFundIds([]);
            setAllocationOverrides({});
            setDropdownOpen(false);
            setError("");
        } catch {
            setError(
                mode === "fund"
                    ? "Unable to add the fund. Please try again."
                    : "Unable to record the expense. Check the available balance and try again.",
            );
        } finally {
            setBusy(false);
        }
    }

    const inputStyle = [
        styles.input,
        {
            backgroundColor: theme.surface,
            borderColor: theme.outline,
            color: theme.text,
        },
    ];

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.container}
        >
            <Text style={[styles.heading, { color: theme.text }]}>
                Expenses
            </Text>

            <View
                style={[
                    styles.balanceCard,
                    {
                        backgroundColor: theme.primaryContainer,
                    },
                ]}
            >
                <Text style={{ color: theme.onPrimaryContainer }}>
                    Available fund balance
                </Text>

                <Text
                    style={[
                        styles.balance,
                        { color: theme.onPrimaryContainer },
                    ]}
                >
                    {availableBalance}
                </Text>
            </View>

            {checking && (
                <View style={styles.syncStatus}>
                    <ActivityIndicator
                        size="small"
                        color={theme.primary}
                    />

                    <Text style={{ color: theme.secondaryText }}>
                        Checking for updates...
                    </Text>
                </View>
            )}

            {fundState.status === "error" && (
                <Text style={{ color: theme.error }}>
                    {fundState.message}
                </Text>
            )}

            {expenseState.status === "error" && (
                <Text style={{ color: theme.error }}>
                    {expenseState.message}
                </Text>
            )}

            {inconsistent && (
                <Text style={{ color: theme.secondaryText }}>
                    Waiting for matching fund and expense records.
                </Text>
            )}

            {(fundState.status === "error" ||
                expenseState.status === "error" ||
                inconsistent) && (
                    <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={refresh}
                        style={styles.link}
                    >
                        <Text style={{ color: theme.primary }}>
                            Try again
                        </Text>
                    </Pressable>
                )}

            {mode === null && (
                <View style={styles.actions}>
                    <Pressable
                        accessibilityRole="button"
                        disabled={!fundsReady || busy}
                        onPress={() => resetEntry("fund")}
                        style={[
                            styles.actionButton,
                            {
                                borderColor: theme.primary,
                                opacity:
                                    fundsReady && !busy ? 1 : 0.6,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.buttonText,
                                { color: theme.primary },
                            ]}
                        >
                            Add fund
                        </Text>
                    </Pressable>

                    <Pressable
                        accessibilityRole="button"
                        disabled={
                            !fundsReady ||
                            busy ||
                            !funds.some(
                                (fund) => fundBalance(fund) > 0,
                            )
                        }
                        onPress={() => resetEntry("expense")}
                        style={[
                            styles.actionButton,
                            {
                                backgroundColor: theme.primary,
                                borderColor: theme.primary,
                                opacity:
                                    fundsReady &&
                                    !busy &&
                                    funds.some(
                                        (fund) => fundBalance(fund) > 0,
                                    )
                                        ? 1
                                        : 0.6,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.buttonText,
                                { color: theme.onPrimary },
                            ]}
                        >
                            Record expense
                        </Text>
                    </Pressable>
                </View>
            )}

            {mode !== null && (
                <View
                    style={[
                        styles.form,
                        { backgroundColor: theme.surface },
                    ]}
                >
                    <Text
                        style={[
                            styles.formHeading,
                            { color: theme.text },
                        ]}
                    >
                        {mode === "fund"
                            ? "Add fund"
                            : "Record variable expense"}
                    </Text>

                    <DateField
                        label={
                            mode === "fund"
                                ? "Fund date"
                                : "Expense date"
                        }
                        value={date}
                        onChange={(value) => {
                            setDate(value);
                            setFundIds([]);
                            setAllocationOverrides({});
                            setDropdownOpen(false);
                        }}
                        maximumDate={today()}
                        disabled={busy}
                    />

                    <Text
                        style={[
                            styles.label,
                            { color: theme.text },
                        ]}
                    >
                        {mode === "fund"
                            ? "Fund description (optional)"
                            : "Expense item"}
                    </Text>

                    <TextInput
                        value={name}
                        onChangeText={setName}
                        placeholder={
                            mode === "fund"
                                ? "e.g. Bank withdrawal"
                                : "e.g. Groceries"
                        }
                        placeholderTextColor={theme.secondaryText}
                        maxLength={120}
                        editable={!busy}
                        style={inputStyle}
                    />

                    {mode === "expense" && (
                        <>
                            <Text
                                style={[
                                    styles.label,
                                    { color: theme.text },
                                ]}
                            >
                                Fund sources
                            </Text>

                            <Pressable
                                accessibilityRole="button"
                                accessibilityState={{
                                    expanded: dropdownOpen,
                                    disabled: busy || !fundsReady,
                                }}
                                disabled={busy || !fundsReady}
                                onPress={() =>
                                    setDropdownOpen(
                                        (current) => !current,
                                    )
                                }
                                style={[
                                    styles.dropdown,
                                    { borderColor: theme.outline },
                                ]}
                            >
                                <Text
                                    style={{
                                        flex: 1,
                                        color: selectedFunds.length > 0
                                            ? theme.text
                                            : theme.secondaryText,
                                    }}
                                >
                                    {selectedFunds.length === 0
                                        ? "Select fund"
                                        : selectedFunds.length === 1
                                            ? selectedFunds[0]?.label || "Fund"
                                            : `${selectedFunds.length} funds selected`}
                                </Text>

                                <Text
                                    style={[
                                        styles.arrow,
                                        { color: theme.primary },
                                    ]}
                                >
                                    {dropdownOpen ? "▴" : "▾"}
                                </Text>
                            </Pressable>

                            {dropdownOpen && (
                                <View
                                    style={[
                                        styles.options,
                                        { borderColor: theme.outline },
                                    ]}
                                >
                                    {eligibleFunds.length === 0 && (
                                        <Text
                                            style={{
                                                color: theme.secondaryText,
                                                paddingVertical: 16,
                                            }}
                                        >
                                            No available fund for this date.
                                        </Text>
                                    )}

                                    {eligibleFunds.map((fund) => {
                                        const selected =
                                            fundIds.includes(fund.id);

                                        return (
                                            <Pressable
                                                key={fund.id}
                                                accessibilityRole="checkbox"
                                                accessibilityState={{
                                                    checked: selected,
                                                }}
                                                disabled={busy || !fundsReady}
                                                onPress={() =>
                                                    toggleFund(fund.id)
                                                }
                                                style={styles.option}
                                            >
                                                <View style={styles.amountRow}>
                                                    <Text
                                                        style={[
                                                            styles.optionName,
                                                            {
                                                                color: theme.text,
                                                                flex: 1,
                                                            },
                                                        ]}
                                                    >
                                                        {fund.label || "Fund"}
                                                    </Text>

                                                    <Text
                                                        style={{
                                                            fontSize: 20,
                                                            color: theme.primary,
                                                        }}
                                                    >
                                                        {selected ? "☑" : "☐"}
                                                    </Text>
                                                </View>

                                                <Text
                                                    style={{
                                                        color: theme.secondaryText,
                                                        fontSize: 13,
                                                    }}
                                                >
                                                    {displayDate(fund.date)}
                                                    {" · "}
                                                    {formatMoney(fund.amount)}
                                                    {" added"}
                                                </Text>

                                                <Text
                                                    style={{
                                                        color: theme.primary,
                                                        marginTop: 4,
                                                    }}
                                                >
                                                    {formatMoney(
                                                        fundBalance(fund),
                                                    )} available
                                                </Text>
                                            </Pressable>
                                        );
                                    })}

                                    <Pressable
                                        accessibilityRole="button"
                                        onPress={() => setDropdownOpen(false)}
                                        style={styles.link}
                                    >
                                        <Text style={{ color: theme.primary }}>
                                            Done
                                        </Text>
                                    </Pressable>
                                </View>
                            )}
                        </>
                    )}

                    <Text
                        style={[
                            styles.label,
                            { color: theme.text },
                        ]}
                    >
                        Amount
                    </Text>

                    <TextInput
                        value={amount}
                        onChangeText={(value) => {
                            setAmount(value);
                            setAllocationOverrides({});
                            setError("");
                        }}
                        placeholder="Amount in BDT"
                        placeholderTextColor={theme.secondaryText}
                        keyboardType="decimal-pad"
                        editable={!busy}
                        style={inputStyle}
                    />

                    {mode === "expense" &&
                        allocationRows.length > 0 && (
                            <View>
                                <Text
                                    style={[
                                        styles.label,
                                        { color: theme.text },
                                    ]}
                                >
                                    Fund allocation
                                </Text>

                                {allocationRows.map((row) => (
                                    <View
                                        key={row.fund.id}
                                        style={styles.amountRow}
                                    >
                                        <View style={{ flex: 1 }}>
                                            <Text
                                                style={{
                                                    color: theme.text,
                                                    fontWeight: "500",
                                                }}
                                            >
                                                {row.fund.label || "Fund"}
                                            </Text>

                                            <Text
                                                style={{
                                                    fontSize: 13,
                                                    marginTop: 4,
                                                    color: theme.secondaryText,
                                                }}
                                            >
                                                {formatMoney(
                                                    fundBalance(row.fund),
                                                )} available
                                            </Text>
                                        </View>

                                        <TextInput
                                            accessibilityLabel={
                                                `Allocation for ${row.fund.label || "Fund"}`
                                            }
                                            value={row.text}
                                            onChangeText={(value) =>
                                                setAllocationOverrides(
                                                    (current) => ({
                                                        ...current,
                                                        [row.fund.id]: value,
                                                    }),
                                                )
                                            }
                                            keyboardType="decimal-pad"
                                            editable={!busy && fundsReady}
                                            style={[
                                                styles.allocationInput,
                                                {
                                                    color: theme.text,
                                                    borderColor: theme.outline,
                                                    backgroundColor: theme.surface,
                                                },
                                            ]}
                                        />
                                    </View>
                                ))}

                                <View style={styles.amountRow}>
                                    <Text
                                        style={{ color: theme.secondaryText }}
                                    >
                                        Allocated
                                    </Text>

                                    <Text style={{ color: theme.text }}>
                                        {allocatedTotal !== null
                                            ? formatMoney(allocatedTotal)
                                            : "—"}
                                    </Text>
                                </View>

                                {requestedAmount !== null &&
                                    requestedAmount > 0 &&
                                    allocatedTotal !== null &&
                                    allocatedTotal !== requestedAmount && (
                                        <Text
                                            style={[
                                                styles.feedback,
                                                { color: theme.error },
                                            ]}
                                        >
                                            {allocatedTotal < requestedAmount
                                                ? `${formatMoney(
                                                    requestedAmount -
                                                    allocatedTotal,
                                                )} remaining. Select another fund or adjust the allocation.`
                                                : "Allocated amount exceeds the expense amount."}
                                        </Text>
                                    )}

                                {!manualValid && (
                                    <Text
                                        style={[
                                            styles.feedback,
                                            { color: theme.error },
                                        ]}
                                    >
                                        Check the allocated amounts and fund balances.
                                    </Text>
                                )}

                                {Object.keys(allocationOverrides).length > 0 && (
                                    <Pressable
                                        accessibilityRole="button"
                                        disabled={busy}
                                        onPress={() =>
                                            setAllocationOverrides({})
                                        }
                                        style={styles.link}
                                    >
                                        <Text
                                            style={{ color: theme.primary }}
                                        >
                                            Reset automatic allocation
                                        </Text>
                                    </Pressable>
                                )}
                            </View>
                        )}

                    {!!error && (
                        <Text
                            accessibilityLiveRegion="polite"
                            style={[
                                styles.feedback,
                                { color: theme.error },
                            ]}
                        >
                            {error}
                        </Text>
                    )}

                    <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                            disabled: !canSave,
                            busy,
                        }}
                        disabled={!canSave}
                        onPress={save}
                        style={[
                            styles.button,
                            {
                                backgroundColor: theme.primary,
                                opacity: canSave ? 1 : 0.6,
                            },
                        ]}
                    >
                        {busy ? (
                            <ActivityIndicator
                                color={theme.onPrimary}
                            />
                        ) : (
                            <Text
                                style={[
                                    styles.buttonText,
                                    { color: theme.onPrimary },
                                ]}
                            >
                                {mode === "fund"
                                    ? "Save fund"
                                    : "Save expense"}
                            </Text>
                        )}
                    </Pressable>

                    <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => resetEntry(null)}
                        style={styles.link}
                    >
                        <Text style={{ color: theme.primary }}>
                            Cancel
                        </Text>
                    </Pressable>
                </View>
            )}

            <Text
                style={[
                    styles.section,
                    { color: theme.text },
                ]}
            >
                Fund history
            </Text>

            {fundsReady && funds.length === 0 && (
                <Text style={{ color: theme.secondaryText }}>
                    No funds added yet.
                </Text>
            )}

            {funds.map((fund) => (
                <View
                    key={fund.id}
                    style={[
                        styles.fundCard,
                        { backgroundColor: theme.surface },
                    ]}
                >
                    <Text
                        style={[
                            styles.fundName,
                            { color: theme.text },
                        ]}
                    >
                        {fund.label || "Fund"}
                    </Text>

                    <Text
                        style={[
                            styles.fundDate,
                            { color: theme.secondaryText },
                        ]}
                    >
                        {displayDate(fund.date)}
                    </Text>

                    <View style={styles.amountRow}>
                        <Text style={{ color: theme.secondaryText }}>
                            Fund added
                        </Text>

                        <Text style={{ color: theme.text }}>
                            {formatMoney(fund.amount)}
                        </Text>
                    </View>

                    <View style={styles.amountRow}>
                        <Text style={{ color: theme.secondaryText }}>
                            Spent
                        </Text>

                        <Text style={{ color: theme.text }}>
                            {formatMoney(fund.spentAmount)}
                        </Text>
                    </View>

                    <View style={styles.amountRow}>
                        <Text style={{ color: theme.primary }}>
                            Available
                        </Text>

                        <Text
                            style={[
                                styles.fundBalance,
                                { color: theme.primary },
                            ]}
                        >
                            {formatMoney(fundBalance(fund))}
                        </Text>
                    </View>

                    {historyConsistent && (
                        <View
                            style={[
                                styles.history,
                                { borderColor: theme.outline },
                            ]}
                        >
                            {(expensesByFund.get(fund.id) ?? [])
                                .length === 0 ? (
                                    <Text
                                        style={{
                                            color: theme.secondaryText,
                                        }}
                                    >
                                        No expenses recorded.
                                    </Text>
                                ) : (
                                    (expensesByFund.get(fund.id) ?? [])
                                        .map((expense) => (
                                            <View
                                                key={expense.id}
                                                style={styles.expenseRow}
                                            >
                                                <View style={{ flex: 1 }}>
                                                    <Text
                                                        style={{
                                                            color: theme.text,
                                                        }}
                                                    >
                                                        {expense.itemName}
                                                    </Text>

                                                    <Text
                                                        style={{
                                                            fontSize: 13,
                                                            color:
                                                                theme.secondaryText,
                                                            marginTop: 4,
                                                        }}
                                                    >
                                                        {displayDate(
                                                            expense.date,
                                                        )}
                                                    </Text>
                                                </View>

                                                <Text
                                                    style={{ color: theme.text }}
                                                >
                                                    {formatMoney(
                                                        expense.amount,
                                                    )}
                                                </Text>
                                            </View>
                                        ))
                                )}
                        </View>
                    )}
                </View>
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 24,
        paddingBottom: 32,
    },
    heading: {
        fontSize: 30,
        fontWeight: "500",
        marginBottom: 24,
    },
    balanceCard: {
        padding: 20,
        borderRadius: 20,
        marginBottom: 16,
    },
    balance: {
        fontSize: 32,
        fontWeight: "600",
        marginTop: 8,
    },
    actions: {
        flexDirection: "row",
        gap: 12,
        marginTop: 8,
    },
    actionButton: {
        flex: 1,
        minHeight: 52,
        borderRadius: 26,
        borderWidth: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 8,
    },
    button: {
        minHeight: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 12,
        marginTop: 8,
    },
    buttonText: {
        fontSize: 14,
        fontWeight: "600",
        textAlign: "center",
    },
    syncStatus: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        paddingVertical: 12,
    },
    form: {
        marginTop: 16,
        padding: 16,
        borderRadius: 20,
    },
    formHeading: {
        fontSize: 20,
        fontWeight: "500",
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: "500",
        marginBottom: 8,
    },
    input: {
        minHeight: 56,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 16,
        fontSize: 16,
        marginBottom: 16,
    },
    allocationInput: {
        width: 96,
        minHeight: 48,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 10,
        fontSize: 16,
        textAlign: "right",
    },
    dropdown: {
        minHeight: 56,
        borderWidth: 1,
        borderRadius: 12,
        padding: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 16,
    },
    arrow: {
        fontSize: 20,
    },
    options: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 12,
        marginBottom: 16,
    },
    option: {
        paddingVertical: 14,
    },
    optionName: {
        fontSize: 16,
        fontWeight: "500",
        marginBottom: 4,
    },
    link: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
    },
    feedback: {
        fontSize: 14,
        marginBottom: 12,
    },
    section: {
        fontSize: 20,
        fontWeight: "500",
        marginTop: 32,
        marginBottom: 16,
    },
    fundCard: {
        borderRadius: 20,
        padding: 16,
        marginBottom: 16,
    },
    fundName: {
        fontSize: 18,
        fontWeight: "500",
    },
    fundDate: {
        fontSize: 13,
        marginTop: 4,
        marginBottom: 12,
    },
    amountRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        paddingVertical: 8,
    },
    fundBalance: {
        fontSize: 18,
        fontWeight: "600",
    },
    history: {
        borderTopWidth: StyleSheet.hairlineWidth,
        marginTop: 12,
        paddingTop: 12,
    },
    expenseRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 10,
    },
});