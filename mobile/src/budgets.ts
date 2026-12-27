import {
    collection,
    doc,
    onSnapshot,
    runTransaction,
    serverTimestamp,
    Timestamp,
    type DocumentSnapshot,
    type QuerySnapshot,
    type FirestoreError,
} from "firebase/firestore";

import { db } from "./firebase";
import { requireVerifiedUser, type LiveState } from "./workspace";

import type {
    FixedBudgetItem,
    Money,
    MonthKey,
    MonthlyBudget,
} from "./domain/models";

import { isMonthKey } from "./domain/dates";
import { isMoney } from "./domain/money";
import { validateBudget } from "./domain/validation";

export interface BudgetSnapshot {
    readonly budget: MonthlyBudget;
    readonly version: Timestamp;
}

export interface BudgetItemInput {
    readonly name: string;
    readonly amount: Money;
}

export function subscribeToBudget(
    workspaceId: string,
    month: MonthKey,
    listener: (state: LiveState<BudgetSnapshot | null>) => void,
): () => void {
    requireVerifiedUser();

    if (!isMonthKey(month)) {
        throw new Error("Invalid budget month.");
    }

    const budgetRef = doc(
        db, "workspaces", workspaceId, "budgets", month,
    );

    const itemsRef = collection(budgetRef, "fixedItems");

    let budgetSnapshot: DocumentSnapshot | undefined;
    let itemsSnapshot: QuerySnapshot | undefined;
    let failed = false;

    const startedAt = Date.now();
    let previousSyncState = "";

    function trace(
        event: string,
        details: Record<string, unknown> = {},
    ) {
        console.info(`[Budget ${month}] ${event}`, {
            subscription: startedAt,
            elapsedMs: Date.now() - startedAt,
            ...details,
        });
    }

    trace("Subscription started");

    listener({ status: "checking" });

    function fail(source: string, error?: FirestoreError) {
        failed = true;

        trace("Error", {
            source,
            code: error?.code ?? "decode-error",
        });

        listener({
            status: "error",
            message: "Unable to retrieve the monthly budget.",
        });
    }

    const stopBudget = onSnapshot(
        budgetRef,
        { includeMetadataChanges: true },
        (snapshot) => {
            budgetSnapshot = snapshot;

            trace("Budget snapshot received", {
                exists: snapshot.exists(),
                fromCache: snapshot.metadata.fromCache,
                pendingWrites: snapshot.metadata.hasPendingWrites,
            });

            reconcileSnapshots();
        },
        (error) => fail("budget", error),
    );

    const stopItems = onSnapshot(
        itemsRef,
        { includeMetadataChanges: true },
        (snapshot) => {
            itemsSnapshot = snapshot;

            trace("Fixed items snapshot received", {
                count: snapshot.size,
                fromCache: snapshot.metadata.fromCache,
                pendingWrites: snapshot.metadata.hasPendingWrites,
            });

            reconcileSnapshots();
        },
        (error) => fail("fixedItems", error),
    );

    function reconcileSnapshots() {
        if (failed) return;

        const syncState = {
            budgetReceived: budgetSnapshot !== undefined,
            budgetFromCache: budgetSnapshot?.metadata.fromCache,
            budgetPendingWrites: budgetSnapshot?.metadata.hasPendingWrites,
            itemsReceived: itemsSnapshot !== undefined,
            itemsFromCache: itemsSnapshot?.metadata.fromCache,
            itemsPendingWrites: itemsSnapshot?.metadata.hasPendingWrites,
        };

        const signature = JSON.stringify(syncState);

        if (signature !== previousSyncState) {
            previousSyncState = signature;
            trace("Snapshot coordination", syncState);
        }

        if (
            !budgetSnapshot ||
            !itemsSnapshot ||
            budgetSnapshot.metadata.fromCache ||
            budgetSnapshot.metadata.hasPendingWrites ||
            itemsSnapshot.metadata.fromCache ||
            itemsSnapshot.metadata.hasPendingWrites
        ) {
            listener({ status: "checking" });
            return;
        }

        if (!budgetSnapshot.exists()) {
            trace("Ready: no monthly budget");
            listener({ status: "ready", data: null });
            return;
        }

        try {
            const data = budgetSnapshot.data();

            if (
                data.id !== month ||
                data.month !== month ||
                data.workspaceId !== workspaceId ||
                typeof data.createdBy !== "string" ||
                !isMoney(data.variableAmount) ||
                !(data.createdAt instanceof Timestamp) ||
                !(data.updatedAt instanceof Timestamp)
            ) {
                throw new Error("Invalid budget record.");
            }

            const fixedItems: FixedBudgetItem[] =
                itemsSnapshot.docs.map((snapshot) => {
                    const item = snapshot.data();

                    if (item.id !== snapshot.id) {
                        throw new Error("Invalid fixed item identity.");
                    }

                    return {
                        id: item.id,
                        name: item.name,
                        amount: item.amount,
                    };
                });

            fixedItems.sort((a, b) =>
                a.name.localeCompare(b.name),
            );

            const budget: MonthlyBudget = {
                id: month,
                workspaceId,
                month,
                fixedItems,
                variableAmount: data.variableAmount,
                createdBy: data.createdBy,
                createdAtMs: data.createdAt.toMillis(),
            };

            validateBudget(budget);

            trace("Ready: monthly budget loaded");

            listener({
                status: "ready",
                data: {
                    budget,
                    version: data.updatedAt,
                },
            });
        } catch {
            fail("decode");
        }
    }

    return () => {
        trace("Subscription stopped");

        stopBudget();
        stopItems();
    };
}

export async function createMonthlyBudget(
    workspaceId: string,
    month: MonthKey,
    variableAmount: Money,
    items: readonly BudgetItemInput[],
): Promise<void> {
    const user = requireVerifiedUser();

    if (user.uid !== workspaceId || !isMonthKey(month)) {
        throw new Error("Invalid budget creation request.");
    }

    const budgetRef = doc(
        db, "workspaces", workspaceId, "budgets", month,
    );

    const itemsRef = collection(budgetRef, "fixedItems");

    const fixedItems = items.map((item) => ({
        id: doc(itemsRef).id,
        name: item.name.trim(),
        amount: item.amount,
    }));

    validateBudget({
        month,
        fixedItems,
        variableAmount,
    });

    await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(budgetRef);

        if (existing.exists()) {
            throw new Error("A budget already exists for this month.");
        }

        transaction.set(budgetRef, {
            id: month,
            workspaceId,
            month,
            variableAmount,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
        });

        for (const item of fixedItems) {
            transaction.set(doc(itemsRef, item.id), {
                ...item,
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                updatedBy: user.uid,
                updatedAt: serverTimestamp(),
            });
        }
    });
}

export interface BudgetEditItemInput extends BudgetItemInput {
    readonly id?: string;
}

export async function updateMonthlyBudget(
    workspaceId: string,
    month: string,
    base: BudgetSnapshot,
    variableAmount: BudgetItemInput["amount"],
    items: readonly BudgetEditItemInput[],
): Promise<void> {
    const user = requireVerifiedUser();

    if (
        user.uid !== workspaceId ||
        !isMonthKey(month) ||
        base.budget.month !== month
    ) {
        throw new Error("Invalid budget update.");
    }

    const budgetRef = doc(
        db,
        "workspaces",
        workspaceId,
        "budgets",
        month,
    );

    const itemsRef = collection(budgetRef, "fixedItems");

    const existingItems = new Map(
        base.budget.fixedItems.map((item) => [item.id, item] as const),
    );

    const selectedIds = new Set<string>();

    const fixedItems = items.map((item) => {
        const id = item.id ?? doc(itemsRef).id;

        if (item.id !== undefined && !existingItems.has(id)) {
            throw new Error("Invalid fixed expense item.");
        }

        if (selectedIds.has(id)) {
            throw new Error("Duplicate fixed expense item.");
        }

        selectedIds.add(id);

        return {
            id,
            name: item.name.trim(),
            amount: item.amount,
        };
    });

    validateBudget({
        ...base.budget,
        variableAmount,
        fixedItems,
    });

    await runTransaction(db, async (transaction) => {
        const current = await transaction.get(budgetRef);

        if (!current.exists()) {
            throw new Error("Monthly budget does not exist.");
        }

        const currentVersion = current.data().updatedAt;

        if (
            !(currentVersion instanceof Timestamp) ||
            !currentVersion.isEqual(base.version)
        ) {
            throw new Error(
                "The budget has changed. Reload it before editing.",
            );
        }

        // Verify the existing fixed items before making any writes.
        for (const item of existingItems.values()) {
            const snapshot = await transaction.get(
                doc(itemsRef, item.id),
            );

            if (
                !snapshot.exists() ||
                snapshot.data().name !== item.name ||
                snapshot.data().amount !== item.amount
            ) {
                throw new Error(
                    "The fixed expenses have changed. Reload the budget.",
                );
            }
        }

        transaction.update(budgetRef, {
            variableAmount,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
        });

        for (const item of fixedItems) {
            const previous = existingItems.get(item.id);
            const itemRef = doc(itemsRef, item.id);

            if (!previous) {
                transaction.set(itemRef, {
                    id: item.id,
                    name: item.name,
                    amount: item.amount,
                    createdBy: user.uid,
                    createdAt: serverTimestamp(),
                    updatedBy: user.uid,
                    updatedAt: serverTimestamp(),
                });

                continue;
            }

            if (
                previous.name !== item.name ||
                previous.amount !== item.amount
            ) {
                transaction.update(itemRef, {
                    name: item.name,
                    amount: item.amount,
                    updatedBy: user.uid,
                    updatedAt: serverTimestamp(),
                });
            }
        }

        for (const id of existingItems.keys()) {
            if (!selectedIds.has(id)) {
                transaction.delete(doc(itemsRef, id));
            }
        }
    });
}
