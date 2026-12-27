import { useEffect, useState } from "react";

import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { auth } from "./firebase";
import { useAppTheme } from "./theme";

import type { LiveState } from "./workspace";

import {
    subscribeToPrivateLoans,
    type PrivateLoanData,
} from "./loans";

import {
    summarizeLoanDashboard,
    type LoanDashboardSummary,
    type LoanSummary,
} from "./domain/loanReports";

import { today } from "./domain/dates";
import { formatMoney } from "./domain/money";

import LoanEntryForm from "./LoanEntryForm";

import LoanDetailsScreen, {
    loanTitle,
    formatLoanDate,
} from "./LoanDetailsScreen";

import {
    FeatureTitle,
    FeatureHeading,
    FeatureText,
    FeatureCard,
    FeatureButton,
    FeatureError,
} from "./FeatureUI";

type ScreenMode = "dashboard" | "entry" | "details";

function currentDhakaTime(date: Date): string {
    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Dhaka",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).format(date);
}

function LoanCard({
    summary,
    onPress,
}: {
    summary: LoanSummary;
    onPress: () => void;
}) {
    const theme = useAppTheme();
    const loan = summary.loan;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open loan from ${loanTitle(loan)}`}
            onPress={onPress}
            style={({ pressed }) => ({
                opacity: pressed ? 0.75 : 1,
            })}
        >
            <FeatureCard>
                <View style={styles.row}>
                    <Text
                        style={[
                            styles.loanName,
                            { color: theme.text },
                        ]}
                    >
                        {loanTitle(loan)}
                    </Text>

                    <Text
                        style={[
                            styles.loanAmount,
                            { color: theme.primary },
                        ]}
                    >
                        {formatMoney(
                            summary.outstandingAmount,
                        )}
                    </Text>
                </View>

                <FeatureText muted small>
                    {loan.type.toUpperCase()} ·{" "}
                    {loan.direction === "received"
                        ? "Received"
                        : "Provided"}
                </FeatureText>

                {summary.status === "completed" ? (
                    <Text
                        style={{
                            fontSize: 12,
                            color: theme.success,
                            fontWeight: "600",
                        }}
                    >
                        Completed ·{" "}
                        {formatMoney(summary.paidAmount)}
                    </Text>
                ) : (
                    <>
                        {summary.nextInstallment && (
                            <FeatureText muted small>
                                Next due:{" "}
                                {formatLoanDate(
                                    summary.nextInstallment.dueDate,
                                )}
                                {summary.nextInstallment.dueTime
                                    ? ` · ${summary.nextInstallment.dueTime}`
                                    : ""}
                            </FeatureText>
                        )}

                        {summary.overdueAmount > 0 && (
                            <Text
                                style={{
                                    fontSize: 12,
                                    fontWeight: "600",
                                    color: theme.error,
                                }}
                            >
                                {formatMoney(
                                    summary.overdueAmount,
                                )} overdue
                            </Text>
                        )}
                    </>
                )}
            </FeatureCard>
        </Pressable>
    );
}

export default function LoansScreen() {
    const theme = useAppTheme();
    const uid = auth.currentUser?.uid;

    const [state, setState] =
        useState<LiveState<PrivateLoanData>>({
            status: "checking",
        });

    const [confirmed, setConfirmed] =
        useState<PrivateLoanData | null>(null);

    const [retry, setRetry] = useState(0);
    const [mode, setMode] =
        useState<ScreenMode>("dashboard");

    const [selectedId, setSelectedId] =
        useState<string | null>(null);

    const [clock, setClock] = useState(new Date());

    useEffect(() => {
        const timer = setInterval(
            () => setClock(new Date()),
            30000,
        );

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        setConfirmed(null);
        setState({ status: "checking" });

        try {
            return subscribeToPrivateLoans((next) => {
                if (next.status === "ready") {
                    setConfirmed(next.data);
                }

                if (next.status === "error") {
                    setConfirmed(null);
                }

                setState(next);
            });
        } catch {
            setState({
                status: "error",
                message: "Unable to access private loans.",
            });
        }
    }, [uid, retry]);

    const ready = state.status === "ready";

    function openLoan(id: string) {
        setSelectedId(id);
        setMode("details");
    }

    function backToDashboard() {
        setSelectedId(null);
        setMode("dashboard");
    }

    if (mode === "entry") {
        return (
            <LoanEntryForm
                onCancel={backToDashboard}
                onSaved={openLoan}
            />
        );
    }

    if (
        state.status === "error" ||
        confirmed === null
    ) {
        return (
            <View style={styles.loading}>
                {state.status === "error" ? (
                    <>
                        <FeatureError
                            message={state.message}
                        />

                        <FeatureButton
                            label="Retry"
                            variant="secondary"
                            onPress={() =>
                                setRetry((value) => value + 1)
                            }
                        />
                    </>
                ) : (
                    <>
                        <ActivityIndicator
                            color={theme.primary}
                        />

                        <FeatureText muted>
                            Loading loans...
                        </FeatureText>
                    </>
                )}
            </View>
        );
    }

    const currentDate = today(clock);
    const currentTime = currentDhakaTime(clock);

    let dashboard: LoanDashboardSummary;

    try {
        dashboard = summarizeLoanDashboard(
            confirmed.loans,
            confirmed.installments,
            currentDate,
            currentTime,
        );
    } catch {
        return (
            <View style={styles.loading}>
                <FeatureError
                    message="Unable to reconcile loan balances."
                />

                <FeatureButton
                    label="Retry"
                    variant="secondary"
                    onPress={() =>
                        setRetry((value) => value + 1)
                    }
                />
            </View>
        );
    }

    if (mode === "details") {
        const selected = [
            ...dashboard.activeLoans,
            ...dashboard.completedLoans,
        ].find(
            (entry) => entry.loan.id === selectedId,
        );

        if (selected) {
            return (
                <LoanDetailsScreen
                    key={selected.loan.id}
                    summary={selected}
                    installments={confirmed.installments}
                    currentDate={currentDate}
                    currentTime={currentTime}
                    ready={ready}
                    onBack={backToDashboard}
                />
            );
        }

        return (
            <View style={styles.loading}>
                <ActivityIndicator color={theme.primary} />

                <FeatureText muted>
                    Loading loan details...
                </FeatureText>

                <FeatureButton
                    label="Back to loans"
                    variant="secondary"
                    onPress={backToDashboard}
                />
            </View>
        );
    }

    return (
        <ScrollView
            contentContainerStyle={styles.container}
        >
            <FeatureTitle>Loans</FeatureTitle>

            <FeatureText muted small>
                Private to your account
            </FeatureText>

            {!ready && (
                <FeatureText muted small>
                    Synchronizing...
                </FeatureText>
            )}

            <View style={styles.summaryRow}>
                <FeatureCard style={styles.summaryCard}>
                    <FeatureText muted small>
                        Outstanding received
                    </FeatureText>

                    <Text
                        style={[
                            styles.summaryAmount,
                            { color: theme.primary },
                        ]}
                    >
                        {formatMoney(
                            dashboard.outstandingReceived,
                        )}
                    </Text>

                    <FeatureText muted small>
                        {formatMoney(
                            dashboard.overdueReceived,
                        )} overdue
                    </FeatureText>
                </FeatureCard>

                <FeatureCard style={styles.summaryCard}>
                    <FeatureText muted small>
                        Outstanding provided
                    </FeatureText>

                    <Text
                        style={[
                            styles.summaryAmount,
                            { color: theme.primary },
                        ]}
                    >
                        {formatMoney(
                            dashboard.outstandingProvided,
                        )}
                    </Text>

                    <FeatureText muted small>
                        {formatMoney(
                            dashboard.overdueProvided,
                        )} overdue
                    </FeatureText>
                </FeatureCard>
            </View>

            <FeatureButton
                label="New loan"
                disabled={!ready}
                onPress={() => setMode("entry")}
            />

            <FeatureHeading>
                Active loans
            </FeatureHeading>

            {dashboard.activeLoans.length === 0 ? (
                <FeatureText muted>
                    No active loans.
                </FeatureText>
            ) : (
                dashboard.activeLoans.map((summary) => (
                    <LoanCard
                        key={summary.loan.id}
                        summary={summary}
                        onPress={() =>
                            openLoan(summary.loan.id)
                        }
                    />
                ))
            )}

            <FeatureHeading>
                Completed loans
            </FeatureHeading>

            {dashboard.completedLoans.length === 0 ? (
                <FeatureText muted>
                    No completed loans.
                </FeatureText>
            ) : (
                dashboard.completedLoans.map((summary) => (
                    <LoanCard
                        key={summary.loan.id}
                        summary={summary}
                        onPress={() =>
                            openLoan(summary.loan.id)
                        }
                    />
                ))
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
    loading: {
        flex: 1,
        padding: 24,
        gap: 16,
        alignItems: "center",
        justifyContent: "center",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },
    summaryRow: {
        flexDirection: "row",
        gap: 10,
    },
    summaryCard: {
        flex: 1,
        minWidth: 0,
    },
    summaryAmount: {
        fontSize: 20,
        fontWeight: "700",
    },
    loanName: {
        flex: 1,
        fontSize: 14,
        fontWeight: "600",
    },
    loanAmount: {
        fontSize: 14,
        fontWeight: "600",
    },
});