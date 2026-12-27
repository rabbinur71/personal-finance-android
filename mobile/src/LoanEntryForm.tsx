import { useRef, useState } from "react";

import {
    ScrollView,
    StyleSheet,
} from "react-native";

import type {
    CashLoanInterest,
    LoanDirection,
    LoanRepaymentFrequency,
    LoanType,
} from "./domain/loanModels";

import type {
    LoanDraft,
    LoanInstallmentInput,
} from "./domain/loanValidation";

import {
    calculateCashRepayable,
    distributeInstallments,
    redistributeCashInstallments,
    MAX_LOAN_INSTALLMENTS,
} from "./domain/loanCalculations";

import {
    generateLoanDueDates,
} from "./domain/loanSchedule";

import { validateLoanCreation } from "./domain/loanValidation";
import { parseMoney, formatMoney, isMoney } from "./domain/money";
import { today } from "./domain/dates";
import { createLoan } from "./loans";

import DateField from "./DateField";

import LoanScheduleEditor, {
    type LoanScheduleRow,
} from "./LoanScheduleEditor";

import {
    FeatureTitle,
    FeatureHeading,
    FeatureText,
    FeatureCard,
    FeatureChoices,
    FeatureInput,
    FeatureButton,
    FeatureError,
} from "./FeatureUI";

interface Props {
    onCancel: () => void;
    onSaved: (loanId: string) => void;
}

function readMoney(
    value: string,
    allowZero = false,
): number {
    const amount = parseMoney(value);

    if (
        typeof amount !== "number" ||
        !isMoney(amount) ||
        amount < (allowZero ? 0 : 1)
    ) {
        throw new Error("Enter a valid amount.");
    }

    return amount;
}

function optionalMoney(
    value: string,
): number | undefined {
    return value.trim()
        ? readMoney(value, true)
        : undefined;
}

function moneyInput(amount: number): string {
    return `${Math.floor(amount / 100)}.${String(
        amount % 100,
    ).padStart(2, "0")}`;
}

function readCount(value: string): number {
    const count = Number(value);

    if (
        !/^\d+$/.test(value.trim()) ||
        !Number.isSafeInteger(count) ||
        count < 1 ||
        count > MAX_LOAN_INSTALLMENTS
    ) {
        throw new Error("Enter a valid installment count.");
    }

    return count;
}

function optionalText(value: string) {
    return value.trim() || undefined;
}

export default function LoanEntryForm({
    onCancel,
    onSaved,
}: Props) {
    const [type, setType] = useState<LoanType>("cash");

    const [direction, setDirection] =
        useState<LoanDirection>("received");

    const [loanDate, setLoanDate] = useState(today());

    const [principal, setPrincipal] = useState("");
    const [personName, setPersonName] = useState("");

    const [provider, setProvider] =
        useState<"bKash" | "other">("bKash");

    const [otherProvider, setOtherProvider] = useState("");
    const [bankName, setBankName] = useState("");
    const [loanProduct, setLoanProduct] = useState("");
    const [reference, setReference] = useState("");
    const [tenure, setTenure] = useState("");
    const [note, setNote] = useState("");

    const [interestMode, setInterestMode] =
        useState<CashLoanInterest["mode"]>("none");

    const [interestValue, setInterestValue] = useState("");
    const [interestRate, setInterestRate] = useState("");
    const [interestAmount, setInterestAmount] = useState("");
    const [chargesAmount, setChargesAmount] = useState("");

    const [frequency, setFrequency] =
        useState<LoanRepaymentFrequency>("once");

    const [countText, setCountText] = useState("1");
    const [firstDueDate, setFirstDueDate] = useState(today());

    const [
        statedInstallmentAmount,
        setStatedInstallmentAmount,
    ] = useState("");

    const [draft, setDraft] = useState<LoanDraft | null>(
        null,
    );

    const [rows, setRows] = useState<LoanScheduleRow[]>([]);

    const rowsRef = useRef<LoanScheduleRow[]>([]);
    const dirtyAmount = useRef<number | null>(null);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    function replaceRows(next: LoanScheduleRow[]) {
        rowsRef.current = next;
        setRows(next);
    }

    function updateRow(
        index: number,
        changes: Partial<LoanScheduleRow>,
    ) {
        replaceRows(
            rowsRef.current.map((row, position) =>
                position === index
                    ? { ...row, ...changes }
                    : row,
            ),
        );
    }

    function buildSchedule() {
        setError("");

        try {
            const principalAmount = readMoney(principal);

            const installmentCount =
                frequency === "once"
                    ? 1
                    : readCount(countText);

            if (firstDueDate < loanDate) {
                throw new Error(
                    "Repayment cannot start before the loan date.",
                );
            }

            const base = {
                loanDate,
                principalAmount,
                totalRepayable: principalAmount,
                installmentCount,
                repaymentFrequency: frequency,
                note: optionalText(note),
            };

            let nextDraft: LoanDraft;

            if (type === "cash") {
                if (!personName.trim()) {
                    throw new Error("Enter the person's name.");
                }

                const interest: CashLoanInterest =
                    interestMode === "none"
                        ? { mode: "none" }
                        : interestMode === "amount"
                            ? {
                                mode: "amount",
                                amount: readMoney(
                                    interestValue,
                                    true,
                                ),
                            }
                            : {
                                mode: "rate",
                                rateBps: readMoney(
                                    interestValue,
                                    true,
                                ),
                            };

                nextDraft = {
                    ...base,
                    type: "cash",
                    direction,
                    personName: personName.trim(),
                    interest,
                    totalRepayable: calculateCashRepayable(
                        principalAmount,
                        interest,
                    ),
                };
            } else {
                const institutional = {
                    ...base,
                    direction: "received" as const,
                    loanReference: optionalText(reference),
                    interestAmount: optionalMoney(
                        interestAmount,
                    ),
                    chargesAmount: optionalMoney(
                        chargesAmount,
                    ),
                };

                if (type === "mfs") {
                    const providerName =
                        provider === "other"
                            ? otherProvider.trim()
                            : provider;

                    if (!providerName) {
                        throw new Error(
                            "Enter the provider name.",
                        );
                    }

                    nextDraft = {
                        ...institutional,
                        type: "mfs",
                        providerName,
                    };
                } else {
                    if (
                        !bankName.trim() ||
                        !loanProduct.trim()
                    ) {
                        throw new Error(
                            "Enter the bank and loan type.",
                        );
                    }

                    let tenureMonths: number | undefined;

                    if (tenure.trim()) {
                        tenureMonths = Number(tenure);

                        if (
                            !/^\d+$/.test(tenure.trim()) ||
                            !Number.isSafeInteger(
                                tenureMonths,
                            ) ||
                            tenureMonths < 1
                        ) {
                            throw new Error(
                                "Enter a valid loan tenure.",
                            );
                        }
                    }

                    nextDraft = {
                        ...institutional,
                        type: "bank",
                        bankName: bankName.trim(),
                        loanProduct: loanProduct.trim(),
                        interestRateBps:
                            optionalMoney(interestRate),
                        tenureMonths,
                    };
                }
            }

            const dates = frequency === "custom"
                ? Array.from(
                    { length: installmentCount },
                    () => firstDueDate,
                )
                : generateLoanDueDates(
                    firstDueDate,
                    installmentCount,
                    frequency,
                );

            const amounts = nextDraft.type === "cash"
                ? distributeInstallments(
                    nextDraft.totalRepayable,
                    installmentCount,
                ).map(moneyInput)
                : Array.from(
                    { length: installmentCount },
                    () =>
                        statedInstallmentAmount.trim()
                            ? moneyInput(
                                readMoney(
                                    statedInstallmentAmount,
                                ),
                            )
                            : "",
                );

            replaceRows(
                dates.map((dueDate, index) => ({
                    dueDate,
                    dueTime: "",
                    amountText: amounts[index],
                })),
            );

            dirtyAmount.current = null;
            setDraft(nextDraft);
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Unable to prepare the schedule.",
            );
        }
    }

    function adjustCashAmount(index: number) {
        if (
            draft?.type !== "cash" ||
            dirtyAmount.current !== index
        ) {
            return;
        }

        const current = rowsRef.current;

        const amounts = redistributeCashInstallments(
            draft.totalRepayable,
            current.length,
            index,
            readMoney(current[index].amountText),
        );

        replaceRows(
            current.map((row, position) => ({
                ...row,
                amountText: moneyInput(amounts[position]),
            })),
        );

        dirtyAmount.current = null;
    }

    function commitAmount(index: number) {
        try {
            adjustCashAmount(index);
            setError("");
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Invalid installment amount.",
            );
        }
    }

    async function save() {
        if (!draft || busy) {
            return;
        }

        setError("");
        setBusy(true);

        try {
            if (dirtyAmount.current !== null) {
                adjustCashAmount(dirtyAmount.current);
            }

            const installments: LoanInstallmentInput[] =
                rowsRef.current.map((row) => ({
                    dueDate: row.dueDate,
                    ...(row.dueTime.trim()
                        ? { dueTime: row.dueTime.trim() }
                        : {}),
                    amount: readMoney(row.amountText),
                }));

            const scheduledTotal = installments.reduce(
                (total, installment) => {
                    const next = total + installment.amount;

                    if (!isMoney(next)) {
                        throw new Error(
                            "Invalid total repayment amount.",
                        );
                    }

                    return next;
                },
                0,
            );

            const finalDraft: LoanDraft =
                draft.type === "cash"
                    ? draft
                    : {
                        ...draft,
                        totalRepayable: scheduledTotal,
                    };

            validateLoanCreation(
                finalDraft,
                installments,
            );

            const loanId = await createLoan(
                finalDraft,
                installments,
            );

            onSaved(loanId);
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Unable to save the loan.",
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.container}
        >
            <FeatureTitle>New loan</FeatureTitle>

            {draft === null ? (
                <>
                    <FeatureChoices<LoanType>
                        label="Loan type"
                        value={type}
                        options={[
                            { value: "cash", label: "Cash" },
                            { value: "mfs", label: "MFS" },
                            { value: "bank", label: "Bank" },
                        ]}
                        onChange={(value) => {
                            setType(value);
                            setDirection("received");
                        }}
                    />

                    {type === "cash" ? (
                        <>
                            <FeatureChoices<LoanDirection>
                                label="Loan direction"
                                value={direction}
                                options={[
                                    {
                                        value: "received",
                                        label: "Loan received",
                                    },
                                    {
                                        value: "provided",
                                        label: "Loan provided",
                                    },
                                ]}
                                onChange={setDirection}
                            />

                            <FeatureInput
                                label="Person's name"
                                value={personName}
                                maxLength={120}
                                onChangeText={setPersonName}
                            />
                        </>
                    ) : (
                        <FeatureText muted>
                            Loan received
                        </FeatureText>
                    )}

                    {type === "mfs" && (
                        <>
                            <FeatureChoices<"bKash" | "other">
                                label="MFS provider"
                                value={provider}
                                options={[
                                    {
                                        value: "bKash",
                                        label: "bKash",
                                    },
                                    {
                                        value: "other",
                                        label: "Other",
                                    },
                                ]}
                                onChange={setProvider}
                            />

                            {provider === "other" && (
                                <FeatureInput
                                    label="Provider name"
                                    value={otherProvider}
                                    maxLength={120}
                                    onChangeText={
                                        setOtherProvider
                                    }
                                />
                            )}
                        </>
                    )}

                    {type === "bank" && (
                        <>
                            <FeatureInput
                                label="Bank name"
                                value={bankName}
                                maxLength={120}
                                onChangeText={setBankName}
                            />

                            <FeatureInput
                                label="Loan type"
                                placeholder="Personal loan"
                                value={loanProduct}
                                maxLength={120}
                                onChangeText={setLoanProduct}
                            />

                            <FeatureInput
                                label="Loan tenure — months (optional)"
                                value={tenure}
                                keyboardType="number-pad"
                                onChangeText={setTenure}
                            />

                            <FeatureInput
                                label="Bank-stated interest rate (%)"
                                value={interestRate}
                                keyboardType="decimal-pad"
                                onChangeText={setInterestRate}
                            />
                        </>
                    )}

                    {type !== "cash" && (
                        <FeatureInput
                            label="Loan reference (optional)"
                            value={reference}
                            maxLength={100}
                            onChangeText={setReference}
                        />
                    )}

                    <DateField
                        label="Loan date"
                        value={loanDate}
                        maximumDate={today()}
                        onChange={(value) => {
                            setLoanDate(value);

                            if (firstDueDate < value) {
                                setFirstDueDate(value);
                            }
                        }}
                    />

                    <FeatureInput
                        label="Loan amount (BDT)"
                        value={principal}
                        keyboardType="decimal-pad"
                        onChangeText={setPrincipal}
                    />

                    {type === "cash" ? (
                        <>
                            <FeatureChoices<
                                CashLoanInterest["mode"]
                            >
                                label="Interest"
                                value={interestMode}
                                options={[
                                    {
                                        value: "none",
                                        label: "None",
                                    },
                                    {
                                        value: "amount",
                                        label: "Fixed amount",
                                    },
                                    {
                                        value: "rate",
                                        label: "Flat percentage",
                                    },
                                ]}
                                onChange={setInterestMode}
                            />

                            {interestMode !== "none" && (
                                <FeatureInput
                                    label={
                                        interestMode === "rate"
                                            ? "Total flat interest (%)"
                                            : "Total interest (BDT)"
                                    }
                                    value={interestValue}
                                    keyboardType="decimal-pad"
                                    onChangeText={
                                        setInterestValue
                                    }
                                />
                            )}
                        </>
                    ) : (
                        <>
                            <FeatureInput
                                label="Total interest (optional)"
                                value={interestAmount}
                                keyboardType="decimal-pad"
                                onChangeText={setInterestAmount}
                            />

                            <FeatureInput
                                label="Repayable charges (optional)"
                                value={chargesAmount}
                                keyboardType="decimal-pad"
                                onChangeText={setChargesAmount}
                            />
                        </>
                    )}

                    <FeatureHeading>
                        Repayment
                    </FeatureHeading>

                    <FeatureChoices<LoanRepaymentFrequency>
                        label="Repayment frequency"
                        value={frequency}
                        options={[
                            { value: "once", label: "Once" },
                            { value: "daily", label: "Daily" },
                            { value: "weekly", label: "Weekly" },
                            {
                                value: "fortnightly",
                                label: "Every 2 weeks",
                            },
                            {
                                value: "monthly",
                                label: "Monthly",
                            },
                            {
                                value: "quarterly",
                                label: "Quarterly",
                            },
                            {
                                value: "custom",
                                label: "Custom dates",
                            },
                        ]}
                        onChange={(value) => {
                            setFrequency(value);

                            if (value === "once") {
                                setCountText("1");
                            }
                        }}
                    />

                    {frequency !== "once" && (
                        <FeatureInput
                            label="Number of installments"
                            value={countText}
                            keyboardType="number-pad"
                            maxLength={3}
                            onChangeText={setCountText}
                        />
                    )}

                    <DateField
                        label="First repayment date"
                        value={firstDueDate}
                        minimumDate={loanDate}
                        onChange={setFirstDueDate}
                    />

                    {type !== "cash" && (
                        <FeatureInput
                            label="Lender-stated regular installment (optional)"
                            value={statedInstallmentAmount}
                            keyboardType="decimal-pad"
                            onChangeText={
                                setStatedInstallmentAmount
                            }
                        />
                    )}

                    <FeatureInput
                        label="Note (optional)"
                        value={note}
                        maxLength={500}
                        multiline
                        onChangeText={setNote}
                    />

                    <FeatureError message={error} />

                    <FeatureButton
                        label="Continue to repayment schedule"
                        onPress={buildSchedule}
                    />

                    <FeatureButton
                        label="Cancel"
                        variant="secondary"
                        onPress={onCancel}
                    />
                </>
            ) : (
                <>
                    <FeatureCard>
                        <FeatureText muted>
                            Loan amount
                        </FeatureText>

                        <FeatureHeading>
                            {formatMoney(draft.principalAmount)}
                        </FeatureHeading>

                        {draft.type === "cash" && (
                            <>
                                <FeatureText muted>
                                    Total repayable
                                </FeatureText>

                                <FeatureHeading>
                                    {formatMoney(
                                        draft.totalRepayable,
                                    )}
                                </FeatureHeading>

                                <FeatureText muted small>
                                    Editing an installment
                                    adjusts the remaining
                                    installments.
                                </FeatureText>
                            </>
                        )}

                        {draft.type !== "cash" && (
                            <FeatureText muted small>
                                Enter or confirm the actual
                                repayment schedule supplied
                                by your lender.
                            </FeatureText>
                        )}
                    </FeatureCard>

                    <LoanScheduleEditor
                        rows={rows}
                        loanDate={draft.loanDate}
                        allowTime={draft.type !== "cash"}
                        disabled={busy}
                        onDateChange={(index, dueDate) =>
                            updateRow(index, { dueDate })
                        }
                        onTimeChange={(index, dueTime) =>
                            updateRow(index, { dueTime })
                        }
                        onAmountChange={(index, amountText) => {
                            if (draft.type === "cash") {
                                dirtyAmount.current = index;
                            }

                            updateRow(index, { amountText });
                        }}
                        onAmountCommit={
                            draft.type === "cash"
                                ? commitAmount
                                : undefined
                        }
                    />

                    <FeatureError message={error} />

                    <FeatureButton
                        label={busy ? "Saving..." : "Save loan"}
                        disabled={busy}
                        onPress={save}
                    />

                    <FeatureButton
                        label="Back to loan details"
                        variant="secondary"
                        disabled={busy}
                        onPress={() => {
                            setDraft(null);
                            setError("");
                        }}
                    />
                </>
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
});