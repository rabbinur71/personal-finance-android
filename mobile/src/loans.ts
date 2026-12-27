import {
    collection,
    doc,
    onSnapshot,
    query,
    where,
    writeBatch,
    runTransaction,
    serverTimestamp,
} from "firebase/firestore";

import { auth, db } from "./firebase";
import type { LiveState } from "./workspace";

import type {
    Loan,
    LoanInstallment,
    LoanPayment,
} from "./domain/loanModels";

import {
    validateLoanCreation,
    prepareLoanPayment,
    type LoanDraft,
    type LoanInstallmentInput,
    type LoanPaymentInput,
} from "./domain/loanValidation";

import {
    decodeLoan,
    decodeLoanInstallment,
    decodeLoanPayment,
} from "./loanRecords";

export interface PrivateLoanData {
    readonly loans: readonly Loan[];
    readonly installments: readonly LoanInstallment[];
}

function requireVerifiedUser(): string {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    return user.uid;
}

function removeUndefined<T extends object>(value: T) {
    return Object.fromEntries(
        Object.entries(value).filter(
            ([, entry]) => entry !== undefined,
        ),
    );
}

export async function createLoan(
    draft: LoanDraft,
    installments: readonly LoanInstallmentInput[],
): Promise<string> {
    const uid = requireVerifiedUser();

    validateLoanCreation(draft, installments);

    const loanRef = doc(
        collection(db, "users", uid, "loans"),
    );

    const batch = writeBatch(db);

    batch.set(loanRef, {
        ...removeUndefined(draft),
        id: loanRef.id,
        ownerUserId: uid,
        createdAt: serverTimestamp(),
    });

    installments.forEach((item, index) => {
        const sequence = index + 1;
        const installmentId = `${loanRef.id}_${sequence}`;

        const installmentRef = doc(
            db,
            "users",
            uid,
            "loanInstallments",
            installmentId,
        );

        batch.set(installmentRef, {
            id: installmentId,
            ownerUserId: uid,
            loanId: loanRef.id,
            sequence,
            dueDate: item.dueDate,
            ...(item.dueTime !== undefined
                ? { dueTime: item.dueTime }
                : {}),
            amount: item.amount,
            paidAmount: 0,
            lastPaymentId: null,
            createdAt: serverTimestamp(),
        });
    });

    await batch.commit();

    return loanRef.id;
}

export function subscribeToPrivateLoans(
    listener: (
        state: LiveState<PrivateLoanData>,
    ) => void,
): () => void {
    const uid = requireVerifiedUser();

    let loans: Loan[] | undefined;
    let installments: LoanInstallment[] | undefined;
    let stopped = false;
    let failed = false;

    let mismatchTimer:
        ReturnType<typeof setTimeout> | undefined;

    function isCurrent(): boolean {
        return !stopped
            && !failed
            && auth.currentUser?.uid === uid
            && auth.currentUser.emailVerified;
    }

    function clearMismatchTimer(): void {
        if (mismatchTimer !== undefined) {
            clearTimeout(mismatchTimer);
            mismatchTimer = undefined;
        }
    }

    function fail(message: string): void {
        if (!isCurrent()) {
            return;
        }

        clearMismatchTimer();

        listener({
            status: "error",
            message,
        });

        failed = true;
    }

    function reconcile(): void {
        if (!isCurrent()) {
            return;
        }

        if (!loans || !installments) {
            clearMismatchTimer();
            listener({ status: "checking" });
            return;
        }

        try {
            const loanIds = new Set(
                loans.map((loan) => loan.id),
            );

            if (
                installments.some(
                    (item) => !loanIds.has(item.loanId),
                )
            ) {
                throw new Error("Unmatched installment.");
            }

            for (const loan of loans) {
                const items = installments
                    .filter(
                        (item) => item.loanId === loan.id,
                    )
                    .sort(
                        (a, b) => a.sequence - b.sequence,
                    );

                if (
                    items.some(
                        (item, index) =>
                            item.sequence !== index + 1,
                    )
                ) {
                    throw new Error("Invalid installment sequence.");
                }

                validateLoanCreation(loan, items);
            }

            clearMismatchTimer();

            listener({
                status: "ready",
                data: {
                    loans,
                    installments,
                },
            });
        } catch {
            listener({ status: "checking" });

            if (mismatchTimer === undefined) {
                mismatchTimer = setTimeout(() => {
                    mismatchTimer = undefined;

                    if (isCurrent()) {
                        listener({
                            status: "error",
                            message:
                                "Unable to reconcile loan records.",
                        });
                    }
                }, 2000);
            }
        }
    }

    listener({ status: "checking" });

    const stopLoans = onSnapshot(
        collection(db, "users", uid, "loans"),
        { includeMetadataChanges: true },
        (snapshot) => {
            if (!isCurrent()) {
                return;
            }

            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                loans = undefined;
                reconcile();
                return;
            }

            try {
                loans = snapshot.docs.map(
                    (entry) => decodeLoan(uid, entry),
                );

                reconcile();
            } catch {
                fail("Unable to read loan records.");
            }
        },
        () => fail("Unable to retrieve loans."),
    );

    const stopInstallments = onSnapshot(
        collection(db, "users", uid, "loanInstallments"),
        { includeMetadataChanges: true },
        (snapshot) => {
            if (!isCurrent()) {
                return;
            }

            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                installments = undefined;
                reconcile();
                return;
            }

            try {
                installments = snapshot.docs.map(
                    (entry) =>
                        decodeLoanInstallment(uid, entry),
                );

                reconcile();
            } catch {
                fail("Unable to read loan installments.");
            }
        },
        () => fail("Unable to retrieve loan installments."),
    );

    return () => {
        stopped = true;
        clearMismatchTimer();
        stopLoans();
        stopInstallments();
    };
}

export async function recordLoanPayment(
    loanId: string,
    installmentId: string,
    payment: LoanPaymentInput,
): Promise<void> {
    const uid = requireVerifiedUser();

    const loanRef = doc(
        db, "users", uid, "loans", loanId,
    );

    const installmentRef = doc(
        db, "users", uid,
        "loanInstallments", installmentId,
    );

    const paymentRef = doc(
        collection(db, "users", uid, "loanPayments"),
    );

    await runTransaction(db, async (transaction) => {
        const loanSnapshot =
            await transaction.get(loanRef);

        const installmentSnapshot =
            await transaction.get(installmentRef);

        const loan = decodeLoan(uid, loanSnapshot);

        const installment = decodeLoanInstallment(
            uid,
            installmentSnapshot,
        );

        const paidAmount = prepareLoanPayment(
            loan,
            installment,
            payment,
        );

        transaction.set(paymentRef, {
            id: paymentRef.id,
            ownerUserId: uid,
            loanId,
            installmentId,
            date: payment.date,
            amount: payment.amount,
            ...(payment.note !== undefined
                ? { note: payment.note }
                : {}),
            createdAt: serverTimestamp(),
        });

        transaction.update(installmentRef, {
            paidAmount,
            lastPaymentId: paymentRef.id,
        });
    });
}

export function subscribeToLoanPayments(
    loanId: string,
    listener: (
        state: LiveState<readonly LoanPayment[]>,
    ) => void,
): () => void {
    const uid = requireVerifiedUser();

    const paymentsQuery = query(
        collection(db, "users", uid, "loanPayments"),
        where("loanId", "==", loanId),
    );

    listener({ status: "checking" });

    return onSnapshot(
        paymentsQuery,
        { includeMetadataChanges: true },
        (snapshot) => {
            if (
                auth.currentUser?.uid !== uid ||
                !auth.currentUser.emailVerified
            ) {
                return;
            }

            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                listener({ status: "checking" });
                return;
            }

            try {
                const payments = snapshot.docs.map(
                    (entry) =>
                        decodeLoanPayment(uid, entry),
                );

                payments.sort(
                    (a, b) =>
                        b.date.localeCompare(a.date) ||
                        b.createdAtMs - a.createdAtMs,
                );

                listener({
                    status: "ready",
                    data: payments,
                });
            } catch {
                listener({
                    status: "error",
                    message:
                        "Unable to read loan payment records.",
                });
            }
        },
        () => {
            listener({
                status: "error",
                message:
                    "Unable to retrieve loan payments.",
            });
        },
    );
}