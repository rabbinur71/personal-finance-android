import {
    collection,
    doc,
    onSnapshot,
    runTransaction,
    serverTimestamp,
    Timestamp,
} from "firebase/firestore";

import { auth, db } from "./firebase";

import type {
    LocalDate,
    Money,
    VariableExpense,
} from "./domain/models";

import { isLocalDate, today } from "./domain/dates";
import { isPositiveMoney, sumMoney } from "./domain/money";
import { validateVariableExpense } from "./domain/validation";
import { decodeFund } from "./funds";
import type { LiveState } from "./workspace";

export function subscribeToVariableExpenses(
    workspaceId: string,
    listener: (
        state: LiveState<readonly VariableExpense[]>,
    ) => void,
): () => void {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    const expensesRef = collection(
        db,
        "workspaces",
        workspaceId,
        "variableExpenses",
    );

    listener({ status: "checking" });

    return onSnapshot(
        expensesRef,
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
                const expenses: VariableExpense[] =
                    snapshot.docs.map((document) => {
                        const data = document.data();
                        const entryId = data.entryId ?? document.id;

                        if (
                            typeof entryId !== "string" ||
                            !/^[A-Za-z0-9]{20}$/.test(entryId) ||
                            data.id !== document.id ||
                            data.workspaceId !== workspaceId ||
                            !/^[A-Za-z0-9]{20}$/.test(document.id) ||
                            !isLocalDate(data.date) ||
                            typeof data.itemName !== "string" ||
                            !data.itemName.trim() ||
                            data.itemName.length > 120 ||
                            typeof data.fundId !== "string" ||
                            !/^[A-Za-z0-9]{20}$/.test(data.fundId) ||
                            !isPositiveMoney(data.amount) ||
                            typeof data.createdBy !== "string" ||
                            !data.createdBy ||
                            !(data.createdAt instanceof Timestamp)
                        ) {
                            throw new Error(
                                "Invalid variable expense record.",
                            );
                        }

                        return {
                            id: document.id,
                            entryId,
                            workspaceId,
                            date: data.date,
                            itemName: data.itemName,
                            fundId: data.fundId,
                            amount: data.amount,
                            createdBy: data.createdBy,
                            createdAtMs: data.createdAt.toMillis(),
                        };
                    });

                expenses.sort(
                    (a, b) =>
                        b.date.localeCompare(a.date) ||
                        b.createdAtMs - a.createdAtMs ||
                        a.id.localeCompare(b.id),
                );

                listener({
                    status: "ready",
                    data: expenses,
                });
            } catch {
                listener({
                    status: "error",
                    message: "Unable to read expense records.",
                });
            }
        },
        () => {
            listener({
                status: "error",
                message: "Unable to retrieve expenses.",
            });
        },
    );
}

export interface ExpenseFundAllocation {
    readonly fundId: string;
    readonly amount: Money;
}

export async function createAllocatedVariableExpense(
    workspaceId: string,
    date: LocalDate,
    itemName: string,
    totalAmount: Money,
    allocations: readonly ExpenseFundAllocation[],
): Promise<void> {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    const cleanName = itemName.trim();

    if (
        !isLocalDate(date) ||
        date > today() ||
        !cleanName ||
        cleanName.length > 120 ||
        !isPositiveMoney(totalAmount) ||
        allocations.length < 1 ||
        allocations.length > 3
    ) {
        throw new Error("Invalid expense details.");
    }

    const fundIds = new Set<string>();

    for (const allocation of allocations) {
        if (
            !/^[A-Za-z0-9]{20}$/.test(allocation.fundId) ||
            !isPositiveMoney(allocation.amount) ||
            fundIds.has(allocation.fundId)
        ) {
            throw new Error("Invalid fund allocation.");
        }

        fundIds.add(allocation.fundId);
    }

    if (
        sumMoney(
            allocations.map((allocation) => allocation.amount),
        ) !== totalAmount
    ) {
        throw new Error(
            "Fund allocations must equal the expense amount.",
        );
    }

    const expensesRef = collection(
        db,
        "workspaces",
        workspaceId,
        "variableExpenses",
    );

    const entryRef = doc(expensesRef);

    const prepared = allocations.map((allocation, index) => ({
        fundId: allocation.fundId,
        amount: allocation.amount,
        fundRef: doc(
            db,
            "workspaces",
            workspaceId,
            "funds",
            allocation.fundId,
        ),
        expenseRef:
            index === 0
                ? entryRef
                : doc(expensesRef),
    }));

    await runTransaction(db, async (transaction) => {
        const checked = await Promise.all(
            prepared.map(async (allocation) => {
                const snapshot = await transaction.get(
                    allocation.fundRef,
                );

                const fund = decodeFund(
                    workspaceId,
                    snapshot,
                );

                validateVariableExpense(
                    {
                        workspaceId,
                        date,
                        itemName: cleanName,
                        fundId: allocation.fundId,
                        amount: allocation.amount,
                    },
                    fund,
                );

                return {
                    ...allocation,
                    fund,
                };
            }),
        );

        // All fund reads and validations are completed before writing.
        for (const allocation of checked) {
            transaction.set(allocation.expenseRef, {
                id: allocation.expenseRef.id,
                entryId: entryRef.id,
                workspaceId,
                date,
                itemName: cleanName,
                fundId: allocation.fundId,
                amount: allocation.amount,
                createdBy: user.uid,
                createdAt: serverTimestamp(),
            });

            transaction.update(allocation.fundRef, {
                spentAmount:
                    allocation.fund.spentAmount +
                    allocation.amount,

                lastExpenseId: allocation.expenseRef.id,
            });
        }
    });
}

export async function createVariableExpense(
    workspaceId: string,
    date: LocalDate,
    itemName: string,
    fundId: string,
    amount: Money,
): Promise<void> {
    await createAllocatedVariableExpense(
        workspaceId,
        date,
        itemName,
        amount,
        [
            {
                fundId,
                amount,
            },
        ],
    );
}