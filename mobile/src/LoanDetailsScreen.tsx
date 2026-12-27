import { useEffect, useState } from "react";

import {
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import type { LocalDate } from "./domain/models";

import type {
    Loan,
    LoanInstallment,
    LoanPayment,
} from "./domain/loanModels";

import type { LiveState } from "./workspace";

import {
    getInstallmentStatus,
    installmentOutstanding,
    type LoanSummary,
} from "./domain/loanReports";

import { today } from "./domain/dates";
import { formatMoney, parseMoney } from "./domain/money";

import {
    recordLoanPayment,
    subscribeToLoanPayments,
} from "./loans";

import { useAppTheme } from "./theme";
import DateField from "./DateField";

import {
    FeatureTitle,
    FeatureHeading,
    FeatureText,
    FeatureCard,
    FeatureButton,
    FeatureInput,
    FeatureError,
} from "./FeatureUI";

interface Props {
    summary: LoanSummary;
    installments: readonly LoanInstallment[];
    currentDate: LocalDate;
    currentTime: string;
    ready: boolean;
    onBack: () => void;
}

export function loanTitle(loan: Loan): string {
    switch (loan.type) {
        case "cash":
            return loan.personName;

        case "mfs":
            return loan.providerName;

        case "bank":
            return loan.bankName;
    }
}

export function formatLoanDate(
    date: LocalDate,
): string {
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Dhaka",
    }).format(
        new Date(`${date}T12:00:00+06:00`),
    );
}

const PAGE_SIZE = 10;

export default function LoanDetailsScreen({
    summary,
    installments,
    currentDate,
    currentTime,
    ready,
    onBack,
}: Props) {
    const theme = useAppTheme();
    const loan = summary.loan;

    const received = loan.direction === "received";

    const [history, setHistory] =
        useState<LiveState<readonly LoanPayment[]>>({
            status: "checking",
        });

    const [selectedId, setSelectedId] =
        useState<string | null>(null);

    const [date, setDate] = useState(today());
    const [amount, setAmount] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const [page, setPage] = useState(0);
    const [historyPage, setHistoryPage] = useState(0);

    const items = installments
        .filter((item) => item.loanId === loan.id)
        .sort((a, b) => a.sequence - b.sequence);

    const selected = items.find(
        (item) => item.id === selectedId,
    );

    const pageCount = Math.max(
        1,
        Math.ceil(items.length / PAGE_SIZE),
    );

    const currentPage = Math.min(
        page,
        pageCount - 1,
    );

    const visibleItems = items.slice(
        currentPage * PAGE_SIZE,
        (currentPage + 1) * PAGE_SIZE,
    );

    useEffect(() => {
        try {
            return subscribeToLoanPayments(
                loan.id,
                setHistory,
            );
        } catch {
            setHistory({
                status: "error",
                message:
                    "Unable to load repayment history.",
            });
        }
    }, [loan.id]);

    function openPayment(item: LoanInstallment) {
        setSelectedId(item.id);

        setAmount(
            (
                installmentOutstanding(item) / 100
            ).toFixed(2),
        );

        setDate(today());
        setNote("");
        setError("");
    }

    async function savePayment() {
        if (!selected || busy || !ready) {
            return;
        }

        setBusy(true);
        setError("");

        try {
            const parsed = parseMoney(amount);

            if (
                typeof parsed !== "number" ||
                parsed <= 0
            ) {
                throw new Error(
                    "Enter a valid payment amount.",
                );
            }

            await recordLoanPayment(
                loan.id,
                selected.id,
                {
                    date,
                    amount: parsed,
                    ...(note.trim()
                        ? { note: note.trim() }
                        : {}),
                },
            );

            setSelectedId(null);
            setAmount("");
            setNote("");
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Unable to record payment.",
            );
        } finally {
            setBusy(false);
        }
    }

    const payments = history.status === "ready"
        ? history.data
        : [];

    const historyPageCount = Math.max(
        1,
        Math.ceil(payments.length / PAGE_SIZE),
    );

    const currentHistoryPage = Math.min(
        historyPage,
        historyPageCount - 1,
    );

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.container}
        >
            <FeatureButton
                label="Back to loans"
                variant="secondary"
                disabled={busy}
                onPress={onBack}
            />

            <FeatureTitle>
                {loanTitle(loan)}
            </FeatureTitle>

            <FeatureText muted>
                {loan.type.toUpperCase()} ·{" "}
                {received
                    ? "Loan received"
                    : "Loan provided"}
            </FeatureText>

            <View
                style={[
                    styles.summary,
                    {
                        backgroundColor:
                            theme.primaryContainer,
                    },
                ]}
            >
                <Text
                    style={{
                        color: theme.onPrimaryContainer,
                        fontSize: 13,
                    }}
                >
                    Outstanding balance
                </Text>

                <Text
                    style={{
                        color: theme.onPrimaryContainer,
                        fontSize: 26,
                        fontWeight: "700",
                    }}
                >
                    {formatMoney(summary.outstandingAmount)}
                </Text>

                <Text
                    style={{
                        color: theme.onPrimaryContainer,
                        fontSize: 12,
                    }}
                >
                    {summary.status === "completed"
                        ? "Completed"
                        : `${formatMoney(
                            summary.overdueAmount,
                        )} overdue`}
                </Text>
            </View>

            <FeatureCard>
                <FeatureHeading>Loan information</FeatureHeading>

                <FeatureText>
                    Loan date: {formatLoanDate(loan.loanDate)}
                </FeatureText>

                <FeatureText>
                    Principal: {formatMoney(loan.principalAmount)}
                </FeatureText>

                <FeatureText>
                    Total repayable:{" "}
                    {formatMoney(loan.totalRepayable)}
                </FeatureText>

                <FeatureText>
                    {received ? "Paid" : "Recovered"}:{" "}
                    {formatMoney(summary.paidAmount)}
                </FeatureText>

                <FeatureText>
                    Installments: {loan.installmentCount}
                </FeatureText>

                {loan.type === "cash" && (
                    <FeatureText>
                        Interest:{" "}
                        {formatMoney(
                            loan.totalRepayable -
                            loan.principalAmount,
                        )}
                    </FeatureText>
                )}

                {loan.type === "bank" && (
                    <FeatureText>
                        Loan type: {loan.loanProduct}
                    </FeatureText>
                )}

                {loan.type !== "cash" &&
                    loan.loanReference && (
                        <FeatureText>
                            Reference: {loan.loanReference}
                        </FeatureText>
                    )}

                {loan.type !== "cash" &&
                    loan.interestAmount !== undefined && (
                        <FeatureText>
                            Interest:{" "}
                            {formatMoney(loan.interestAmount)}
                        </FeatureText>
                    )}

                {loan.type !== "cash" &&
                    loan.chargesAmount !== undefined && (
                        <FeatureText>
                            Charges:{" "}
                            {formatMoney(loan.chargesAmount)}
                        </FeatureText>
                    )}

                {loan.type === "bank" &&
                    loan.interestRateBps !== undefined && (
                        <FeatureText>
                            Interest rate:{" "}
                            {loan.interestRateBps / 100}%
                        </FeatureText>
                    )}

                {loan.type === "bank" &&
                    loan.tenureMonths !== undefined && (
                        <FeatureText>
                            Tenure: {loan.tenureMonths} months
                        </FeatureText>
                    )}

                {loan.note && (
                    <FeatureText muted>
                        {loan.note}
                    </FeatureText>
                )}
            </FeatureCard>

            {selected && (
                <FeatureCard>
                    <FeatureHeading>
                        {received
                            ? "Record repayment"
                            : "Record recovery"}
                    </FeatureHeading>

                    <FeatureText muted>
                        Installment {selected.sequence} ·
                        Outstanding:{" "}
                        {formatMoney(
                            installmentOutstanding(selected),
                        )}
                    </FeatureText>

                    <DateField
                        label="Actual payment date"
                        value={date}
                        minimumDate={loan.loanDate}
                        maximumDate={today()}
                        disabled={busy}
                        onChange={setDate}
                    />

                    <FeatureInput
                        label="Amount (BDT)"
                        value={amount}
                        keyboardType="decimal-pad"
                        editable={!busy}
                        onChangeText={setAmount}
                    />

                    <FeatureInput
                        label="Note (optional)"
                        value={note}
                        maxLength={500}
                        editable={!busy}
                        onChangeText={setNote}
                    />

                    <FeatureError message={error} />

                    <FeatureButton
                        label={busy ? "Saving..." : "Record payment"}
                        disabled={
                            busy ||
                            !ready ||
                            installmentOutstanding(selected) === 0
                        }
                        onPress={savePayment}
                    />

                    <FeatureButton
                        label="Cancel"
                        variant="secondary"
                        disabled={busy}
                        onPress={() => {
                            setSelectedId(null);
                            setError("");
                        }}
                    />
                </FeatureCard>
            )}

            <FeatureHeading>
                Repayment schedule
            </FeatureHeading>

            {visibleItems.map((item) => {
                const status = getInstallmentStatus(
                    item,
                    currentDate,
                    currentTime,
                );

                return (
                    <FeatureCard key={item.id}>
                        <View style={styles.row}>
                            <Text
                                style={[
                                    styles.entry,
                                    { color: theme.text },
                                ]}
                            >
                                Installment {item.sequence}
                            </Text>

                            <Text
                                style={[
                                    styles.entry,
                                    { color: theme.text },
                                ]}
                            >
                                {formatMoney(item.amount)}
                            </Text>
                        </View>

                        <FeatureText muted small>
                            {formatLoanDate(item.dueDate)}
                            {item.dueTime
                                ? ` · ${item.dueTime}`
                                : ""}
                        </FeatureText>

                        <Text
                            style={{
                                fontSize: 12,
                                fontWeight: "600",
                                color: status === "overdue"
                                    ? theme.error
                                    : status === "paid"
                                        ? theme.success
                                        : theme.secondaryText,
                            }}
                        >
                            {status.toUpperCase()} ·{" "}
                            {formatMoney(
                                installmentOutstanding(item),
                            )} remaining
                        </Text>

                        {status !== "paid" && (
                            <FeatureButton
                                label={
                                    received
                                        ? "Record repayment"
                                        : "Record recovery"
                                }
                                variant="secondary"
                                disabled={busy || !ready}
                                onPress={() => openPayment(item)}
                            />
                        )}
                    </FeatureCard>
                );
            })}

            {pageCount > 1 && (
                <View style={styles.row}>
                    <FeatureButton
                        label="Previous"
                        variant="secondary"
                        disabled={currentPage === 0}
                        onPress={() =>
                            setPage(currentPage - 1)
                        }
                    />

                    <FeatureText muted small>
                        {currentPage + 1} / {pageCount}
                    </FeatureText>

                    <FeatureButton
                        label="Next"
                        variant="secondary"
                        disabled={
                            currentPage === pageCount - 1
                        }
                        onPress={() =>
                            setPage(currentPage + 1)
                        }
                    />
                </View>
            )}

            <FeatureHeading>
                Payment history
            </FeatureHeading>

            {history.status === "checking" && (
                <FeatureText muted>
                    Loading payment history...
                </FeatureText>
            )}

            {history.status === "error" && (
                <FeatureError message={history.message} />
            )}

            {history.status === "ready" &&
                payments.length === 0 && (
                    <FeatureText muted>
                        No payments recorded.
                    </FeatureText>
                )}

            {payments.slice(
                currentHistoryPage * PAGE_SIZE,
                (currentHistoryPage + 1) * PAGE_SIZE,
            ).map((payment) => (
                <FeatureCard key={payment.id}>
                    <View style={styles.row}>
                        <FeatureText>
                            {formatLoanDate(payment.date)}
                        </FeatureText>

                        <FeatureText>
                            {formatMoney(payment.amount)}
                        </FeatureText>
                    </View>

                    {payment.note && (
                        <FeatureText muted small>
                            {payment.note}
                        </FeatureText>
                    )}
                </FeatureCard>
            ))}

            {historyPageCount > 1 && (
                <View style={styles.row}>
                    <FeatureButton
                        label="Previous"
                        variant="secondary"
                        disabled={currentHistoryPage === 0}
                        onPress={() =>
                            setHistoryPage(
                                currentHistoryPage - 1,
                            )
                        }
                    />

                    <FeatureText muted small>
                        {currentHistoryPage + 1} /{" "}
                        {historyPageCount}
                    </FeatureText>

                    <FeatureButton
                        label="Next"
                        variant="secondary"
                        disabled={
                            currentHistoryPage ===
                            historyPageCount - 1
                        }
                        onPress={() =>
                            setHistoryPage(
                                currentHistoryPage + 1,
                            )
                        }
                    />
                </View>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 16,
        gap: 14,
        paddingBottom: 28,
    },
    summary: {
        borderRadius: 16,
        padding: 16,
        gap: 8,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },
    entry: {
        fontSize: 14,
        fontWeight: "600",
    },
});