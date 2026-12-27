import { useEffect, useRef, useState } from "react";

import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";

import {
    createMonthlyBudget,
    updateMonthlyBudget,
    subscribeToBudget,
    type BudgetEditItemInput,
    type BudgetSnapshot,
} from "./budgets";

import {
    budgetTotal,
    fixedBudgetTotal,
} from "./domain/calculations";

import { monthOf, today } from "./domain/dates";
import { formatMoney, parseMoney, sumMoney } from "./domain/money";
import type { MemberRecord, LiveState } from "./workspace";
import { useAppTheme } from "./theme";
import type { FixedExpensePayment } from "./domain/models";
import { subscribeToFixedPayments } from "./fixedPayments";
import FixedPaymentForm from "./FixedPaymentForm";

interface DraftItem {
    key: number;
    id?: string;
    name: string;
    amount: string;
}

function sameBudget(
    previous: BudgetSnapshot,
    current: BudgetSnapshot,
): boolean {
    return (
        previous.version.isEqual(current.version) &&
        previous.budget.variableAmount === current.budget.variableAmount &&
        previous.budget.fixedItems.length === current.budget.fixedItems.length &&
        previous.budget.fixedItems.every((item) =>
            current.budget.fixedItems.some(
                (other) =>
                    other.id === item.id &&
                    other.name === item.name &&
                    other.amount === item.amount,
            ),
        )
    );
}

export default function BudgetScreen({
    membership,
}: {
    membership: MemberRecord;
}) {
    const theme = useAppTheme();

    const [month, setMonth] = useState(monthOf(today()));

    const [liveState, setLiveState] = useState<
        LiveState<BudgetSnapshot | null>
    >({ status: "checking" });

    const cachedBudgets = useRef(
        new Map<string, BudgetSnapshot | null>(),
    );

    const refreshing =
        liveState.status === "checking" &&
        cachedBudgets.current.has(month);

    const state: LiveState<BudgetSnapshot | null> = refreshing
        ? {
            status: "ready",
            data: cachedBudgets.current.get(month) ?? null,
        }
        : liveState;

    const [items, setItems] = useState<DraftItem[]>([]);
    const [variable, setVariable] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);

    const [editingBudget, setEditingBudget] =
        useState<BudgetSnapshot | null>(null);

    const [paymentState, setPaymentState] = useState<
        LiveState<readonly FixedExpensePayment[]>
    >({ status: "checking" });

    const paymentsReady = paymentState.status === "ready";

    const payments =
        paymentState.status === "ready"
            ? paymentState.data
            : [];

    const paidByItem = new Map(
        payments.map((payment) => [
            payment.fixedItemId,
            payment,
        ]),
    );

    const nextKey = useRef(1);
    const owner = membership.role === "owner";

    const paymentConflict =
        editingBudget !== null &&
        paymentsReady &&
        payments.some((payment) => {
            const item = items.find(
                (draft) => draft.id === payment.fixedItemId,
            );

            return (
                !item ||
                item.name.trim() !== payment.itemName ||
                parseMoney(item.amount) !== payment.amount
            );
        });

    const editConflict =
        editingBudget !== null &&
        (
            paymentConflict ||
            (
                liveState.status === "ready" &&
                (
                    liveState.data === null ||
                    !sameBudget(editingBudget, liveState.data)
                )
            )
        );

    const editorDisabled =
        busy ||
        editConflict ||
        (editingBudget !== null && !paymentsReady);

    const canSave =
        owner &&
        !busy &&
        liveState.status === "ready" &&
        (
            editingBudget !== null
                ? paymentsReady && !editConflict
                : liveState.data === null
        );

    useEffect(() => {
        let active = true;

        const unsubscribe = subscribeToBudget(
            membership.workspaceId,
            month,
            (nextState) => {
                if (!active) return;

                if (nextState.status === "ready") {
                    cachedBudgets.current.delete(month);
                    cachedBudgets.current.set(month, nextState.data);

                    if (cachedBudgets.current.size > 6) {
                        const oldest =
                            cachedBudgets.current.keys().next().value;

                        if (oldest !== undefined) {
                            cachedBudgets.current.delete(oldest);
                        }
                    }
                } else if (nextState.status === "error") {
                    cachedBudgets.current.delete(month);
                }

                setLiveState(nextState);
            },
        );

        return () => {
            active = false;
            unsubscribe();
        };
    }, [membership.workspaceId, month, retry]);

    useEffect(() => {
        let active = true;

        setPaymentState({ status: "checking" });

        const unsubscribe = subscribeToFixedPayments(
            membership.workspaceId,
            month,
            (nextState) => {
                if (active) {
                    setPaymentState(nextState);
                }
            },
        );

        return () => {
            active = false;
            unsubscribe();
        };
    }, [membership.workspaceId, month, retry]);

    const monthLabel = new Intl.DateTimeFormat("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(new Date(`${month}-01T00:00:00Z`));

    function clearDraft() {
        setEditingBudget(null);
        setItems([]);
        setVariable("");
        setError("");
    }

    function changeMonth(offset: number) {
        if (busy) return;

        function apply() {
            const date = new Date(`${month}-01T00:00:00Z`);
            date.setUTCMonth(date.getUTCMonth() + offset);

            setLiveState({ status: "checking" });
            setPaymentState({ status: "checking" });
            setMonth(date.toISOString().slice(0, 7));

            clearDraft();
        }

        if (
            editingBudget !== null ||
            items.some((item) => item.name || item.amount) ||
            variable
        ) {
            Alert.alert(
                "Discard unsaved budget?",
                "Your unsaved entries will be lost.",
                [
                    {
                        text: "Cancel",
                        style: "cancel",
                    },
                    {
                        text: "Discard",
                        onPress: apply,
                        style: "destructive",
                    },
                ],
            );
        } else {
            apply();
        }
    }

    function beginEdit() {
        if (
            !owner ||
            busy ||
            !paymentsReady ||
            liveState.status !== "ready" ||
            liveState.data === null
        ) {
            return;
        }

        const current = liveState.data;

        setItems(
            current.budget.fixedItems.map((item) => ({
                key: nextKey.current++,
                id: item.id,
                name: item.name,
                amount: (item.amount / 100).toFixed(2),
            })),
        );

        setVariable(
            (current.budget.variableAmount / 100).toFixed(2),
        );

        setError("");
        setEditingBudget(current);
    }

    function cancelEdit() {
        if (busy) return;

        Alert.alert(
            "Discard budget changes?",
            "The saved budget will remain unchanged.",
            [
                {
                    text: "Keep editing",
                    style: "cancel",
                },
                {
                    text: "Discard",
                    style: "destructive",
                    onPress: clearDraft,
                },
            ],
        );
    }

    function updateItem(
        key: number,
        field: "name" | "amount",
        value: string,
    ) {
        setItems((current) =>
            current.map((item) =>
                item.key === key
                    ? { ...item, [field]: value }
                    : item,
            ),
        );
    }

    function draftTotal(): string {
        try {
            const amounts = [
                ...items.map((item) =>
                    parseMoney(item.amount || "0"),
                ),
                parseMoney(variable || "0"),
            ];

            if (amounts.some((amount) => amount === null)) {
                return "—";
            }

            return formatMoney(sumMoney(amounts as number[]));
        } catch {
            return "—";
        }
    }

    async function save() {
        if (!canSave) return;

        setError("");

        const variableAmount = parseMoney(variable);
        const fixedItems: BudgetEditItemInput[] = [];

        if (variableAmount === null) {
            setError("Enter a valid variable budget amount.");
            return;
        }

        for (const item of items) {
            const amount = parseMoney(item.amount);

            if (
                !item.name.trim() ||
                amount === null ||
                amount <= 0
            ) {
                setError("Complete all fixed expense items.");
                return;
            }

            fixedItems.push({
                ...(item.id !== undefined ? { id: item.id } : {}),
                name: item.name.trim(),
                amount,
            });
        }

        setBusy(true);

        try {
            if (editingBudget !== null) {
                await updateMonthlyBudget(
                    membership.workspaceId,
                    month,
                    editingBudget,
                    variableAmount,
                    fixedItems,
                );
            } else {
                await createMonthlyBudget(
                    membership.workspaceId,
                    month,
                    variableAmount,
                    fixedItems,
                );
            }

            clearDraft();
        } catch {
            setError(
                editingBudget !== null
                    ? "Unable to update the budget. Please try again."
                    : "Unable to save the budget. Please try again.",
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
                Monthly budget
            </Text>

            <View style={styles.monthNav}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous month"
                    disabled={busy}
                    onPress={() => changeMonth(-1)}
                    style={styles.monthButton}
                >
                    <Text
                        style={[
                            styles.chevron,
                            { color: theme.primary },
                        ]}
                    >
                        ‹
                    </Text>
                </Pressable>

                <Text style={[styles.month, { color: theme.text }]}>
                    {monthLabel}
                </Text>

                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next month"
                    disabled={busy}
                    onPress={() => changeMonth(1)}
                    style={styles.monthButton}
                >
                    <Text
                        style={[
                            styles.chevron,
                            { color: theme.primary },
                        ]}
                    >
                        ›
                    </Text>
                </Pressable>
            </View>

            {liveState.status === "checking" && (
                <View style={styles.syncStatus}>
                    <ActivityIndicator
                        size="small"
                        color={theme.primary}
                    />

                    <Text
                        accessibilityLiveRegion="polite"
                        style={{ color: theme.secondaryText }}
                    >
                        {refreshing
                            ? "Checking for updates..."
                            : "Loading monthly budget..."}
                    </Text>
                </View>
            )}

            {state.status === "error" && (
                <View>
                    <Text style={{ color: theme.error }}>
                        {state.message}
                    </Text>

                    <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                            setLiveState({ status: "checking" });
                            setRetry((value) => value + 1);
                        }}
                        style={styles.link}
                    >
                        <Text style={{ color: theme.primary }}>
                            Try again
                        </Text>
                    </Pressable>
                </View>
            )}

            {state.status === "ready" &&
                state.data !== null &&
                editingBudget === null && (
                    <>
                        <View
                            style={[
                                styles.totalCard,
                                {
                                    backgroundColor:
                                        theme.primaryContainer,
                                },
                            ]}
                        >
                            <Text
                                style={{
                                    color: theme.onPrimaryContainer,
                                }}
                            >
                                Total monthly budget
                            </Text>

                            <Text
                                style={[
                                    styles.total,
                                    {
                                        color: theme.onPrimaryContainer,
                                    },
                                ]}
                            >
                                {formatMoney(
                                    budgetTotal(state.data.budget),
                                )}
                            </Text>
                        </View>

                        <Text
                            style={[
                                styles.section,
                                { color: theme.text },
                            ]}
                        >
                            Fixed expenses
                        </Text>

                        {state.data.budget.fixedItems.map((item) => {
                            const payment = paidByItem.get(item.id);

                            return (
                                <View
                                    key={item.id}
                                    style={styles.amountRow}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text
                                            style={[
                                                styles.itemName,
                                                { color: theme.text },
                                            ]}
                                        >
                                            {item.name}
                                        </Text>

                                        {paymentsReady && (
                                            <Text
                                                style={{
                                                    fontSize: 13,
                                                    marginTop: 4,
                                                    color: payment
                                                        ? theme.primary
                                                        : theme.secondaryText,
                                                }}
                                            >
                                                {payment
                                                    ? `Paid · ${new Intl.DateTimeFormat(
                                                        "en-GB",
                                                        {
                                                            day: "numeric",
                                                            month: "short",
                                                            year: "numeric",
                                                            timeZone: "UTC",
                                                        },
                                                    ).format(
                                                        new Date(
                                                            `${payment.date}T00:00:00Z`,
                                                        ),
                                                    )}`
                                                    : "Unpaid"}
                                            </Text>
                                        )}
                                    </View>

                                    <Text style={{ color: theme.text }}>
                                        {formatMoney(item.amount)}
                                    </Text>
                                </View>
                            );
                        })}

                        <View style={styles.amountRow}>
                            <Text
                                style={{
                                    color: theme.secondaryText,
                                }}
                            >
                                Fixed expense total
                            </Text>

                            <Text style={{ color: theme.text }}>
                                {formatMoney(
                                    fixedBudgetTotal(state.data.budget),
                                )}
                            </Text>
                        </View>

                        <Text
                            style={[
                                styles.section,
                                { color: theme.text },
                            ]}
                        >
                            Variable expense budget
                        </Text>

                        <Text
                            style={[
                                styles.amount,
                                { color: theme.text },
                            ]}
                        >
                            {formatMoney(
                                state.data.budget.variableAmount,
                            )}
                        </Text>

                        {paymentState.status === "checking" && (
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
                                    Checking payment status...
                                </Text>
                            </View>
                        )}

                        {paymentState.status === "error" && (
                            <>
                                <Text style={{ color: theme.error }}>
                                    {paymentState.message}
                                </Text>

                                <Pressable
                                    accessibilityRole="button"
                                    onPress={() =>
                                        setRetry((value) => value + 1)
                                    }
                                    style={styles.link}
                                >
                                    <Text
                                        style={{ color: theme.primary }}
                                    >
                                        Try again
                                    </Text>
                                </Pressable>
                            </>
                        )}

                        <FixedPaymentForm
                            key={month}
                            budget={state.data.budget}
                            payments={payments}
                            ready={
                                paymentsReady &&
                                liveState.status === "ready" &&
                                !busy
                            }
                        />

                        {owner && (
                            <Pressable
                                accessibilityRole="button"
                                disabled={
                                    busy ||
                                    refreshing ||
                                    !paymentsReady
                                }
                                onPress={beginEdit}
                                style={[
                                    styles.button,
                                    styles.editButton,
                                    {
                                        backgroundColor: theme.primary,
                                        opacity:
                                            busy ||
                                            refreshing ||
                                            !paymentsReady
                                                ? 0.6
                                                : 1,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.buttonText,
                                        { color: theme.onPrimary },
                                    ]}
                                >
                                    Edit budget
                                </Text>
                            </Pressable>
                        )}
                    </>
                )}

            {state.status === "ready" &&
                owner &&
                (state.data === null || editingBudget !== null) && (
                    <>
                        {editingBudget !== null && (
                            <Text
                                style={[
                                    styles.editLabel,
                                    { color: theme.primary },
                                ]}
                            >
                                Editing budget
                            </Text>
                        )}

                        <Text
                            style={[
                                styles.section,
                                { color: theme.text },
                            ]}
                        >
                            Fixed expenses
                        </Text>

                        {items.map((item) => {
                            const locked =
                                item.id !== undefined &&
                                paidByItem.has(item.id);

                            return (
                                <View
                                    key={item.key}
                                    style={[
                                        styles.itemCard,
                                        { backgroundColor: theme.surface },
                                    ]}
                                >
                                    <TextInput
                                        value={item.name}
                                        onChangeText={(value) =>
                                            updateItem(
                                                item.key,
                                                "name",
                                                value,
                                            )
                                        }
                                        placeholder="Expense item"
                                        placeholderTextColor={
                                            theme.secondaryText
                                        }
                                        accessibilityLabel="Fixed expense item name"
                                        maxLength={120}
                                        editable={
                                            !editorDisabled && !locked
                                        }
                                        style={[
                                            inputStyle,
                                            locked && { opacity: 0.65 },
                                        ]}
                                    />

                                    <TextInput
                                        value={item.amount}
                                        onChangeText={(value) =>
                                            updateItem(
                                                item.key,
                                                "amount",
                                                value,
                                            )
                                        }
                                        placeholder="Amount in BDT"
                                        placeholderTextColor={
                                            theme.secondaryText
                                        }
                                        accessibilityLabel="Fixed expense amount"
                                        keyboardType="decimal-pad"
                                        editable={
                                            !editorDisabled && !locked
                                        }
                                        style={[
                                            inputStyle,
                                            locked && { opacity: 0.65 },
                                        ]}
                                    />

                                    {locked ? (
                                        <Text
                                            style={{
                                                color: theme.primary,
                                                fontSize: 14,
                                            }}
                                        >
                                            Paid · Locked
                                        </Text>
                                    ) : (
                                        <Pressable
                                            accessibilityRole="button"
                                            disabled={editorDisabled}
                                            onPress={() =>
                                                setItems((current) =>
                                                    current.filter(
                                                        (row) =>
                                                            row.key !==
                                                            item.key,
                                                    ),
                                                )
                                            }
                                            style={styles.link}
                                        >
                                            <Text
                                                style={{ color: theme.error }}
                                            >
                                                Remove item
                                            </Text>
                                        </Pressable>
                                    )}
                                </View>
                            );
                        })}

                        <Pressable
                            accessibilityRole="button"
                            disabled={editorDisabled}
                            onPress={() =>
                                setItems((current) => [
                                    ...current,
                                    {
                                        key: nextKey.current++,
                                        name: "",
                                        amount: "",
                                    },
                                ])
                            }
                            style={styles.link}
                        >
                            <Text style={{ color: theme.primary }}>
                                + Add fixed expense
                            </Text>
                        </Pressable>

                        <Text
                            style={[
                                styles.section,
                                { color: theme.text },
                            ]}
                        >
                            Variable expense budget
                        </Text>

                        <TextInput
                            value={variable}
                            onChangeText={setVariable}
                            placeholder="Amount in BDT"
                            placeholderTextColor={theme.secondaryText}
                            accessibilityLabel="Variable expense budget"
                            keyboardType="decimal-pad"
                            editable={!editorDisabled}
                            style={inputStyle}
                        />

                        <View
                            style={[
                                styles.totalCard,
                                {
                                    backgroundColor:
                                        theme.primaryContainer,
                                },
                            ]}
                        >
                            <Text
                                style={{
                                    color: theme.onPrimaryContainer,
                                }}
                            >
                                Total monthly budget
                            </Text>

                            <Text
                                style={[
                                    styles.total,
                                    {
                                        color: theme.onPrimaryContainer,
                                    },
                                ]}
                            >
                                {draftTotal()}
                            </Text>
                        </View>

                        {editConflict && !busy && (
                            <Text
                                accessibilityLiveRegion="polite"
                                style={[
                                    styles.feedback,
                                    { color: theme.error },
                                ]}
                            >
                                The budget or payment status has changed.
                                Cancel and reopen the budget editor.
                            </Text>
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
                                    {editingBudget !== null
                                        ? "Save changes"
                                        : "Save monthly budget"}
                                </Text>
                            )}
                        </Pressable>

                        {editingBudget !== null && (
                            <Pressable
                                accessibilityRole="button"
                                disabled={busy}
                                onPress={cancelEdit}
                                style={styles.cancelButton}
                            >
                                <Text
                                    style={[
                                        styles.buttonText,
                                        { color: theme.primary },
                                    ]}
                                >
                                    Cancel
                                </Text>
                            </Pressable>
                        )}
                    </>
                )}

            {state.status === "ready" &&
                state.data === null &&
                !owner && (
                    <Text style={{ color: theme.secondaryText }}>
                        {refreshing
                            ? "No budget in the last confirmed update."
                            : "No budget has been prepared for this month."}
                    </Text>
                )}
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
        marginBottom: 16,
    },
    monthNav: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 24,
    },
    monthButton: {
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
    },
    month: {
        fontSize: 18,
        fontWeight: "500",
    },
    chevron: {
        fontSize: 32,
    },
    syncStatus: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        paddingVertical: 12,
    },
    section: {
        fontSize: 20,
        fontWeight: "500",
        marginTop: 24,
        marginBottom: 16,
    },
    itemCard: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
    },
    input: {
        minHeight: 56,
        borderWidth: 1,
        borderRadius: 12,
        fontSize: 16,
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    totalCard: {
        borderRadius: 20,
        padding: 20,
        marginVertical: 16,
    },
    total: {
        fontSize: 32,
        fontWeight: "600",
        marginTop: 8,
    },
    amountRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 16,
        paddingVertical: 12,
    },
    itemName: {
        fontSize: 16,
        flex: 1,
    },
    amount: {
        fontSize: 24,
        fontWeight: "500",
    },
    button: {
        minHeight: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
    },
    buttonText: {
        fontSize: 16,
        fontWeight: "600",
    },
    editButton: {
        marginTop: 32,
    },
    editLabel: {
        fontSize: 16,
        fontWeight: "500",
    },
    cancelButton: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 8,
    },
    link: {
        minHeight: 48,
        justifyContent: "center",
    },
    feedback: {
        marginBottom: 16,
        fontSize: 14,
    },
});