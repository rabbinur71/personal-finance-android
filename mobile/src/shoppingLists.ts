import {
    collection,
    doc,
    onSnapshot,
    query,
    where,
    getDocsFromServer,
    setDoc,
    updateDoc,
    deleteDoc,
    writeBatch,
    runTransaction,
    serverTimestamp,
} from "firebase/firestore";

import { auth, db } from "./firebase";
import type { LiveState } from "./workspace";

import type {
    ShoppingCategory,
    ShoppingList,
    ShoppingItem,
    ShoppingItemStatus,
} from "./domain/shoppingModels";

import {
    prepareShoppingList,
    validateShoppingCategoryName,
    validateShoppingItem,
    validateShoppingItemStatus,
    type ShoppingItemInput,
} from "./domain/shopping";

import {
    decodeShoppingCategory,
    decodeShoppingList,
    decodeShoppingItem,
    type ShoppingListRecord,
} from "./shoppingRecords";

const SHOPPING_BATCH_SIZE = 8;

export interface ShoppingData {
    readonly categories: readonly ShoppingCategory[];
    readonly lists: readonly ShoppingList[];
    readonly items: readonly ShoppingItem[];
    readonly pendingDeletions: readonly ShoppingListRecord[];
}

function requireVerifiedUser(): string {
    const user = auth.currentUser;

    if (!user || !user.emailVerified) {
        throw new Error("Verified account required.");
    }

    return user.uid;
}

function categoriesRef(workspaceId: string) {
    return collection(
        db, "workspaces",
        workspaceId, "shoppingCategories",
    );
}

function listsRef(workspaceId: string) {
    return collection(
        db, "workspaces",
        workspaceId, "shoppingLists",
    );
}

function itemsRef(workspaceId: string) {
    return collection(
        db, "workspaces",
        workspaceId, "shoppingItems",
    );
}

export function subscribeToShoppingData(
    workspaceId: string,
    listener: (
        state: LiveState<ShoppingData>,
    ) => void,
): () => void {
    const uid = requireVerifiedUser();

    let categories: ShoppingCategory[] | undefined;
    let lists: ShoppingListRecord[] | undefined;
    let items: ShoppingItem[] | undefined;

    let stopped = false;
    let failed = false;

    function isCurrent(): boolean {
        return !stopped
            && !failed
            && auth.currentUser?.uid === uid
            && auth.currentUser.emailVerified;
    }

    function fail(message: string): void {
        if (isCurrent()) {
            listener({ status: "error", message });
            failed = true;
        }
    }

    function reconcile(): void {
        if (!isCurrent()) {
            return;
        }

        if (!categories || !lists || !items) {
            listener({ status: "checking" });
            return;
        }

        const activeLists = lists.filter(
            (list) => list.deletedAtMs === null,
        );

        const activeIds = new Set(
            activeLists.map((list) => list.id),
        );

        listener({
            status: "ready",
            data: {
                categories,
                lists: activeLists,
                items: items.filter(
                    (item) => activeIds.has(item.listId),
                ),
                pendingDeletions: lists.filter(
                    (list) => list.deletedAtMs !== null,
                ),
            },
        });
    }

    listener({ status: "checking" });

    const stopCategories = onSnapshot(
        categoriesRef(workspaceId),
        { includeMetadataChanges: true },
        (snapshot) => {
            if (!isCurrent()) {
                return;
            }

            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                categories = undefined;
                reconcile();
                return;
            }

            try {
                categories = snapshot.docs.map(
                    (entry) =>
                        decodeShoppingCategory(workspaceId, entry),
                );

                categories.sort(
                    (a, b) => a.name.localeCompare(b.name),
                );

                reconcile();
            } catch {
                fail("Unable to read shopping categories.");
            }
        },
        () => fail("Unable to retrieve shopping categories."),
    );

    const stopLists = onSnapshot(
        listsRef(workspaceId),
        { includeMetadataChanges: true },
        (snapshot) => {
            if (!isCurrent()) {
                return;
            }

            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                lists = undefined;
                reconcile();
                return;
            }

            try {
                lists = snapshot.docs.map(
                    (entry) =>
                        decodeShoppingList(workspaceId, entry),
                );

                reconcile();
            } catch {
                fail("Unable to read shopping lists.");
            }
        },
        () => fail("Unable to retrieve shopping lists."),
    );

    const stopItems = onSnapshot(
        itemsRef(workspaceId),
        { includeMetadataChanges: true },
        (snapshot) => {
            if (!isCurrent()) {
                return;
            }

            if (
                snapshot.metadata.fromCache ||
                snapshot.metadata.hasPendingWrites
            ) {
                items = undefined;
                reconcile();
                return;
            }

            try {
                items = snapshot.docs.map(
                    (entry) =>
                        decodeShoppingItem(workspaceId, entry),
                );

                items.sort(
                    (a, b) =>
                        a.createdAtMs - b.createdAtMs ||
                        a.id.localeCompare(b.id),
                );

                reconcile();
            } catch {
                fail("Unable to read shopping items.");
            }
        },
        () => fail("Unable to retrieve shopping items."),
    );

    return () => {
        stopped = true;
        stopCategories();
        stopLists();
        stopItems();
    };
}

export async function createShoppingCategory(
    workspaceId: string,
    name: string,
): Promise<string> {
    const uid = requireVerifiedUser();
    const categoryRef = doc(categoriesRef(workspaceId));

    await setDoc(categoryRef, {
        id: categoryRef.id,
        workspaceId,
        name: validateShoppingCategoryName(name),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
    });

    return categoryRef.id;
}

export async function renameShoppingCategory(
    workspaceId: string,
    categoryId: string,
    name: string,
): Promise<void> {
    const uid = requireVerifiedUser();

    await updateDoc(
        doc(categoriesRef(workspaceId), categoryId),
        {
            name: validateShoppingCategoryName(name),
            updatedBy: uid,
            updatedAt: serverTimestamp(),
        },
    );
}

export async function deleteShoppingCategory(
    workspaceId: string,
    categoryId: string,
): Promise<void> {
    requireVerifiedUser();

    await deleteDoc(
        doc(categoriesRef(workspaceId), categoryId),
    );
}

export async function createShoppingList(
    workspaceId: string,
    categoryId: string,
): Promise<string> {
    const uid = requireVerifiedUser();

    const categoryRef = doc(
        categoriesRef(workspaceId),
        categoryId,
    );

    const listRef = doc(listsRef(workspaceId));

    await runTransaction(db, async (transaction) => {
        const snapshot =
            await transaction.get(categoryRef);

        const category = decodeShoppingCategory(
            workspaceId,
            snapshot,
        );

        transaction.set(listRef, {
            ...prepareShoppingList(category),
            id: listRef.id,
            workspaceId,
            createdBy: uid,
            createdAt: serverTimestamp(),
            deletedBy: null,
            deletedAt: null,
        });
    });

    return listRef.id;
}

export async function addShoppingItem(
    workspaceId: string,
    listId: string,
    input: ShoppingItemInput,
): Promise<void> {
    const uid = requireVerifiedUser();
    const itemRef = doc(itemsRef(workspaceId));

    await setDoc(itemRef, {
        ...validateShoppingItem(input),
        id: itemRef.id,
        workspaceId,
        listId,
        status: "pending",
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
    });
}

export async function updateShoppingItem(
    workspaceId: string,
    itemId: string,
    input: ShoppingItemInput,
): Promise<void> {
    const uid = requireVerifiedUser();

    await updateDoc(
        doc(itemsRef(workspaceId), itemId),
        {
            ...validateShoppingItem(input),
            updatedBy: uid,
            updatedAt: serverTimestamp(),
        },
    );
}

export async function setShoppingItemStatus(
    workspaceId: string,
    itemId: string,
    status: ShoppingItemStatus,
): Promise<void> {
    const uid = requireVerifiedUser();

    validateShoppingItemStatus(status);

    await updateDoc(
        doc(itemsRef(workspaceId), itemId),
        {
            status,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
        },
    );
}

export async function deleteShoppingItem(
    workspaceId: string,
    itemId: string,
): Promise<void> {
    requireVerifiedUser();

    await deleteDoc(
        doc(itemsRef(workspaceId), itemId),
    );
}

export async function fulfillShoppingList(
    workspaceId: string,
    listId: string,
    resolution: "purchased" | "notNeeded",
): Promise<void> {
    const uid = requireVerifiedUser();

    if (
        resolution !== "purchased" &&
        resolution !== "notNeeded"
    ) {
        throw new Error("Invalid list resolution.");
    }

    const listRef = doc(
        listsRef(workspaceId),
        listId,
    );

    const snapshot = await getDocsFromServer(
        query(
            itemsRef(workspaceId),
            where("listId", "==", listId),
        ),
    );

    for (
        let index = 0;
        index < snapshot.docs.length;
        index += SHOPPING_BATCH_SIZE
    ) {
        const group = snapshot.docs.slice(
            index,
            index + SHOPPING_BATCH_SIZE,
        );

        await runTransaction(db, async (transaction) => {
            const listSnapshot =
                await transaction.get(listRef);

            const list = decodeShoppingList(
                workspaceId,
                listSnapshot,
            );

            if (list.deletedAtMs !== null) {
                throw new Error("Shopping list was deleted.");
            }

            const currentItems = await Promise.all(
                group.map(
                    (entry) => transaction.get(entry.ref),
                ),
            );

            for (const current of currentItems) {
                if (!current.exists()) {
                    continue;
                }

                const item = decodeShoppingItem(
                    workspaceId,
                    current,
                );

                if (
                    item.listId === listId &&
                    item.status === "pending"
                ) {
                    transaction.update(current.ref, {
                        status: resolution,
                        updatedBy: uid,
                        updatedAt: serverTimestamp(),
                    });
                }
            }
        });
    }
}

export async function deleteShoppingList(
    workspaceId: string,
    listId: string,
): Promise<void> {
    const uid = requireVerifiedUser();

    const listRef = doc(
        listsRef(workspaceId),
        listId,
    );

    await runTransaction(db, async (transaction) => {
        const snapshot =
            await transaction.get(listRef);

        if (!snapshot.exists()) {
            return;
        }

        const list = decodeShoppingList(
            workspaceId,
            snapshot,
        );

        if (list.deletedAtMs === null) {
            transaction.update(listRef, {
                deletedBy: uid,
                deletedAt: serverTimestamp(),
            });
        }
    });

    const snapshot = await getDocsFromServer(
        query(
            itemsRef(workspaceId),
            where("listId", "==", listId),
        ),
    );

    for (
        let index = 0;
        index < snapshot.docs.length;
        index += SHOPPING_BATCH_SIZE
    ) {
        const batch = writeBatch(db);

        snapshot.docs
            .slice(index, index + SHOPPING_BATCH_SIZE)
            .forEach((entry) => {
                batch.delete(entry.ref);
            });

        await batch.commit();
    }

    await runTransaction(db, async (transaction) => {
        const snapshot =
            await transaction.get(listRef);

        if (!snapshot.exists()) {
            return;
        }

        const list = decodeShoppingList(
            workspaceId,
            snapshot,
        );

        if (list.deletedAtMs === null) {
            throw new Error("Shopping list is not marked for deletion.");
        }

        transaction.delete(listRef);
    });
}