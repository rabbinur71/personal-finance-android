import { useState } from "react";

import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import type {
    FixedExpensePayment,
    MonthlyBudget,
} from "./domain/models";

import { today } from "./domain/dates";
import { formatMoney } from "./domain/money";
import { recordFixedExpensePayment } from "./fixedPayments";
import DateField from "./DateField";
import { useAppTheme } from "./theme";

interface FixedPaymentFormProps {
    budget: MonthlyBudget;
    payments: readonly FixedExpensePayment[];
    ready: boolean;
}

export default function FixedPaymentForm({
    budget,
    payments,
    ready,
}: FixedPaymentFormProps) {
    const theme = useAppTheme();

    const [open, setOpen] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [selectedId, setSelectedId] = useState("");
    const [date, setDate] = useState(today());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const minimumDate = `${budget.month}-01`;
    const maximumDate = today();

    const paidIds = new Set(
        payments.map((payment) => payment.fixedItemId),
    );

    const unpaidItems = budget.fixedItems.filter(
        (item) => !paidIds.has(item.id),
    );

    const selectedItem = unpaidItems.find(
        (item) => item.id === selectedId,
    );

    const eligible =
        minimumDate <= maximumDate &&
        unpaidItems.length > 0;

    const canRecord = ready && eligible && !busy;

    const canSave =
        canRecord &&
        selectedItem !== undefined &&
        date >= minimumDate &&
        date <= maximumDate;

    function begin() {
        if (!canRecord) return;

        setSelectedId("");
        setDate(today());
        setDropdownOpen(false);
        setError("");
        setOpen(true);
    }

    function close() {
        if (busy) return;

        setOpen(false);
        setDropdownOpen(false);
        setSelectedId("");
        setError("");
    }

    async function save() {
        if (!canSave || !selectedItem) return;

        setBusy(true);
        setError("");

        try {
            await recordFixedExpensePayment(
                budget,
                selectedItem.id,
                date,
            );

            setOpen(false);
            setDropdownOpen(false);
            setSelectedId("");
        } catch {
            setError(
                "Unable to record the payment. Check the expense status and try again.",
            );
        } finally {
            setBusy(false);
        }
    }

    if (!open) {
        if (ready && !eligible) {
            return null;
        }

        return (
            <Pressable
                accessibilityRole="button"
                disabled={!canRecord}
                onPress={begin}
                style={[
                    styles.button,
                    {
                        backgroundColor: theme.primary,
                        opacity: canRecord ? 1 : 0.6,
                    },
                ]}
            >
                <Text
                    style={[
                        styles.buttonText,
                        { color: theme.onPrimary },
                    ]}
                >
                    Record fixed expense payment
                </Text>
            </Pressable>
        );
    }

    return (
        <View
            style={[
                styles.form,
                { backgroundColor: theme.surface },
            ]}
        >
            <Text
                style={[
                    styles.heading,
                    { color: theme.text },
                ]}
            >
                Record fixed payment
            </Text>

            <Text
                style={[
                    styles.label,
                    { color: theme.text },
                ]}
            >
                Fixed expense
            </Text>

            <Pressable
                accessibilityRole="button"
                accessibilityState={{
                    expanded: dropdownOpen,
                    disabled: !ready || busy,
                }}
                disabled={!ready || busy}
                onPress={() =>
                    setDropdownOpen((current) => !current)
                }
                style={[
                    styles.dropdown,
                    { borderColor: theme.outline },
                ]}
            >
                <Text
                    style={[
                        styles.itemName,
                        {
                            color: selectedItem
                                ? theme.text
                                : theme.secondaryText,
                        },
                    ]}
                >
                    {selectedItem?.name ?? "Select fixed expense"}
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
                    {unpaidItems.map((item) => (
                        <Pressable
                            key={item.id}
                            accessibilityRole="button"
                            disabled={!ready || busy}
                            onPress={() => {
                                setSelectedId(item.id);
                                setDropdownOpen(false);
                                setError("");
                            }}
                            style={styles.option}
                        >
                            <Text
                                style={[
                                    styles.itemName,
                                    { color: theme.text },
                                ]}
                            >
                                {item.name}
                            </Text>

                            <Text style={{ color: theme.text }}>
                                {formatMoney(item.amount)}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            )}

            {selectedItem && (
                <View
                    style={[
                        styles.amountCard,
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
                        Payment amount
                    </Text>

                    <Text
                        style={[
                            styles.amount,
                            {
                                color: theme.onPrimaryContainer,
                            },
                        ]}
                    >
                        {formatMoney(selectedItem.amount)}
                    </Text>
                </View>
            )}

            <DateField
                label="Payment date"
                value={date}
                onChange={setDate}
                minimumDate={minimumDate}
                maximumDate={maximumDate}
                disabled={!ready || busy}
            />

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
                        Confirm payment
                    </Text>
                )}
            </Pressable>

            <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={close}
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
        </View>
    );
}

const styles = StyleSheet.create({
    form: {
        padding: 16,
        borderRadius: 20,
        marginTop: 24,
    },
    heading: {
        fontSize: 20,
        fontWeight: "500",
        marginBottom: 24,
    },
    label: {
        fontSize: 14,
        fontWeight: "500",
        marginBottom: 8,
    },
    dropdown: {
        minHeight: 56,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 12,
    },
    itemName: {
        flex: 1,
        fontSize: 16,
    },
    arrow: {
        fontSize: 20,
    },
    options: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 12,
        marginBottom: 12,
    },
    option: {
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        paddingVertical: 12,
    },
    amountCard: {
        padding: 16,
        borderRadius: 16,
        marginBottom: 16,
    },
    amount: {
        fontSize: 28,
        fontWeight: "600",
        marginTop: 8,
    },
    button: {
        minHeight: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 16,
        marginTop: 16,
    },
    buttonText: {
        fontSize: 16,
        fontWeight: "600",
    },
    cancelButton: {
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 8,
    },
    feedback: {
        fontSize: 14,
        marginTop: 8,
    },
});