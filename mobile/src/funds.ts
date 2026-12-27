import {
    collection,
    doc,
    onSnapshot,
    setDoc,
    serverTimestamp,
    Timestamp,
    type DocumentSnapshot,
} from "firebase/firestore";

import { auth, db } from "./firebase";

import type {
    Fund,
    LocalDate,
    Money,
} from "./domain/models";

import { isLocalDate, today } from "./domain/dates";
import { isMoney, isPositiveMoney } from "./domain/money";
import { validateFund } from "./domain/validation";
import type { LiveState } from "./workspace";

export function decodeFund(
    workspaceId: string,
    snapshot: DocumentSnapshot,
): Fund {
    if (!snapshot.exists()) {
        throw new Error("Fund does not exist.");
    }

    const data = snapshot.data();

    if (
        data.id !== snapshot.id ||
        data.workspaceId !== workspaceId ||
        !/^[A-Za-z0-9]{20}$/.test(snapshot.id) ||
        !isLocalDate(data.date) ||
        typeof data.label !== "string" ||
        data.label.length > 120 ||
        !isPositiveMoney(data.amount) ||
        !isMoney(data.spentAmount) ||
        data.spentAmount < 0 ||
        data.spentAmount > data.amount ||
        typeof data.createdBy !== "string" ||
        !data.createdBy ||
        !(data.createdAt instanceof Timestamp)
    ) {
        throw new Error("Invalid fund record.");
    }

    if (
        (
            data.spentAmount === 0 &&
            data.lastExpenseId !== null
        ) ||
        (
            data.spentAmount > 0 &&
            (
                typeof data.lastExpenseId !== "string" ||
                !/^[A-Za-z0-9]{20}$/.test(data.lastExpenseId)
            )
        )
    ) {
        throw new Error("Invalid fund balance reference.");
    }

    return {
        id: snapshot.id,
        workspaceId,
        date: data.date,
        ...(data.label ? { label: data.label } : {}),
        amount: data.amount,
        spentAmount: data.spentAmount,
        createdBy: data.createdBy,
        createdAtMs: data.createdAt.toMillis(),
    };
}

export function subscribeToFunds(
    workspaceId: string,
    listener: (
        state: LiveState<readonly Fund[]>,
    ) => void,
): () => void {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    const fundsRef = collection(
        db,
        "workspaces",
        workspaceId,
        "funds",
    );

    listener({ status: "checking" });

    return onSnapshot(
        fundsRef,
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
                const funds = snapshot.docs.map(
                    (document) =>
                        decodeFund(workspaceId, document),
                );

                funds.sort(
                    (a, b) =>
                        b.date.localeCompare(a.date) ||
                        b.createdAtMs - a.createdAtMs ||
                        a.id.localeCompare(b.id),
                );

                listener({
                    status: "ready",
                    data: funds,
                });
            } catch {
                listener({
                    status: "error",
                    message: "Unable to read fund records.",
                });
            }
        },
        () => {
            listener({
                status: "error",
                message: "Unable to retrieve funds.",
            });
        },
    );
}

export async function createFund(
    workspaceId: string,
    date: LocalDate,
    amount: Money,
    label: string,
): Promise<void> {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    validateFund({ date, amount });

    if (date > today()) {
        throw new Error("Fund date cannot be in the future.");
    }

    const cleanLabel = label.trim();

    if (cleanLabel.length > 120) {
        throw new Error("Fund label is too long.");
    }

    const fundsRef = collection(
        db,
        "workspaces",
        workspaceId,
        "funds",
    );

    const fundRef = doc(fundsRef);

    await setDoc(fundRef, {
        id: fundRef.id,
        workspaceId,
        date,
        label: cleanLabel,
        amount,
        spentAmount: 0,
        lastExpenseId: null,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
    });
}