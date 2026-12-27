import {
    collection,
    doc,
    onSnapshot,
    query,
    where,
    runTransaction,
    serverTimestamp,
    Timestamp,
} from "firebase/firestore";

import { auth, db } from "./firebase";

import type {
    FixedExpensePayment,
    LocalDate,
    MonthlyBudget,
} from "./domain/models";

import {
    isLocalDate,
    isMonthKey,
    monthOf,
    today,
} from "./domain/dates";

import { isPositiveMoney } from "./domain/money";
import { prepareFixedExpensePayment } from "./domain/validation";
import type { LiveState } from "./workspace";

export function subscribeToFixedPayments(
    workspaceId: string,
    month: string | null,
    listener: (
        state: LiveState<readonly FixedExpensePayment[]>,
    ) => void,
): () => void {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    if (month !== null && !isMonthKey(month)) {
        throw new Error("Invalid budget month.");
    }

    const paymentsRef = collection(
        db,
        "workspaces",
        workspaceId,
        "fixedPayments",
    );

    const paymentsQuery =
        month === null
            ? paymentsRef
            : query(
                paymentsRef,
                where("budgetMonth", "==", month),
            );

    listener({ status: "checking" });

    return onSnapshot(
        paymentsQuery,
        { includeMetadataChanges: true },
        (snapshot) => {
            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                listener({ status: "checking" });
                return;
            }

            try {
                const payments: FixedExpensePayment[] =
                    snapshot.docs.map((document) => {
                        const data = document.data();
                        const budgetMonth = data.budgetMonth;

                        if (
                            data.id !== document.id ||
                            data.workspaceId !== workspaceId ||
                            !isMonthKey(budgetMonth) ||
                            (month !== null && budgetMonth !== month) ||
                            typeof data.fixedItemId !== "string" ||
                            !/^[A-Za-z0-9]{20}$/.test(data.fixedItemId) ||
                            document.id !== `${budgetMonth}_${data.fixedItemId}` ||
                            typeof data.itemName !== "string" ||
                            !data.itemName.trim() ||
                            !isPositiveMoney(data.amount) ||
                            !isLocalDate(data.date) ||
                            monthOf(data.date) < budgetMonth ||
                            typeof data.createdBy !== "string" ||
                            !data.createdBy ||
                            !(data.createdAt instanceof Timestamp)
                        ) {
                            throw new Error(
                                "Invalid fixed payment record.",
                            );
                        }

                        return {
                            id: document.id,
                            workspaceId,
                            budgetMonth,
                            fixedItemId: data.fixedItemId,
                            itemName: data.itemName,
                            amount: data.amount,
                            date: data.date,
                            createdBy: data.createdBy,
                            createdAtMs: data.createdAt.toMillis(),
                        };
                    });

                payments.sort(
                    (a, b) =>
                        a.date.localeCompare(b.date) ||
                        a.itemName.localeCompare(b.itemName) ||
                        a.id.localeCompare(b.id),
                );

                listener({
                    status: "ready",
                    data: payments,
                });
            } catch {
                listener({
                    status: "error",
                    message: "Unable to read fixed expense payments.",
                });
            }
        },
        () => {
            listener({
                status: "error",
                message: "Unable to retrieve fixed expense payments.",
            });
        },
    );
}

export async function recordFixedExpensePayment(
    budget: MonthlyBudget,
    fixedItemId: string,
    date: LocalDate,
): Promise<void> {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    if (date > today()) {
        throw new Error("Payment date cannot be in the future.");
    }

    const payment = prepareFixedExpensePayment(
        budget,
        fixedItemId,
        date,
        [],
    );

    const paymentId =
        `${payment.budgetMonth}_${payment.fixedItemId}`;

    const budgetRef = doc(
        db,
        "workspaces",
        payment.workspaceId,
        "budgets",
        payment.budgetMonth,
    );

    const itemRef = doc(
        budgetRef,
        "fixedItems",
        payment.fixedItemId,
    );

    const paymentRef = doc(
        db,
        "workspaces",
        payment.workspaceId,
        "fixedPayments",
        paymentId,
    );

    await runTransaction(db, async (transaction) => {
        const currentBudget = await transaction.get(budgetRef);
        const currentItem = await transaction.get(itemRef);
        const existingPayment = await transaction.get(paymentRef);

        if (!currentBudget.exists() || !currentItem.exists()) {
            throw new Error(
                "The budget or fixed expense item no longer exists.",
            );
        }

        if (existingPayment.exists()) {
            throw new Error(
                "This fixed expense has already been paid.",
            );
        }

        const item = currentItem.data();

        if (
            item.name !== payment.itemName ||
            item.amount !== payment.amount
        ) {
            throw new Error(
                "The fixed expense has changed. Review it before payment.",
            );
        }

        transaction.set(paymentRef, {
            id: paymentId,
            workspaceId: payment.workspaceId,
            budgetMonth: payment.budgetMonth,
            fixedItemId: payment.fixedItemId,
            itemName: payment.itemName,
            amount: payment.amount,
            date: payment.date,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
        });
    });
}
