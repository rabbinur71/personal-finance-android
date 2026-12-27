import {
    Timestamp,
    type DocumentSnapshot,
} from "firebase/firestore";

import type { RecordMetadata } from "./domain/models";

import type {
    ShoppingCategory,
    ShoppingList,
    ShoppingItem,
} from "./domain/shoppingModels";

import { isLocalDate } from "./domain/dates";

import {
    validateShoppingCategoryName,
    validateShoppingItem,
    validateShoppingItemStatus,
} from "./domain/shopping";

const recordIdPattern = /^[A-Za-z0-9]{20}$/;

export interface ShoppingListRecord extends ShoppingList {
    readonly deletedAtMs: number | null;
    readonly deletedBy: string | null;
}

function decodeMetadata(
    workspaceId: string,
    snapshot: DocumentSnapshot,
): RecordMetadata {
    if (!snapshot.exists()) {
        throw new Error("Shopping record does not exist.");
    }

    const data = snapshot.data();

    if (
        data.id !== snapshot.id ||
        !recordIdPattern.test(snapshot.id) ||
        data.workspaceId !== workspaceId ||
        typeof data.createdBy !== "string" ||
        !data.createdBy ||
        !(data.createdAt instanceof Timestamp)
    ) {
        throw new Error("Invalid shopping record metadata.");
    }

    return {
        id: snapshot.id,
        workspaceId,
        createdBy: data.createdBy,
        createdAtMs: data.createdAt.toMillis(),
    };
}

export function decodeShoppingCategory(
    workspaceId: string,
    snapshot: DocumentSnapshot,
): ShoppingCategory {
    const metadata = decodeMetadata(
        workspaceId,
        snapshot,
    );

    const data = snapshot.data()!;

    if (
        typeof data.name !== "string" ||
        typeof data.updatedBy !== "string" ||
        !data.updatedBy ||
        !(data.updatedAt instanceof Timestamp)
    ) {
        throw new Error("Invalid shopping category.");
    }

    return {
        ...metadata,
        name: validateShoppingCategoryName(data.name),
    };
}

export function decodeShoppingList(
    workspaceId: string,
    snapshot: DocumentSnapshot,
): ShoppingListRecord {
    const metadata = decodeMetadata(
        workspaceId,
        snapshot,
    );

    const data = snapshot.data()!;

    if (
        typeof data.categoryId !== "string" ||
        !recordIdPattern.test(data.categoryId) ||
        typeof data.categoryName !== "string" ||
        !isLocalDate(data.date)
    ) {
        throw new Error("Invalid shopping list.");
    }

    if (
        !(
            data.deletedAt === null &&
            data.deletedBy === null
        ) &&
        !(
            data.deletedAt instanceof Timestamp &&
            typeof data.deletedBy === "string" &&
            data.deletedBy.length > 0
        )
    ) {
        throw new Error("Invalid shopping list deletion state.");
    }

    return {
        ...metadata,
        categoryId: data.categoryId,
        categoryName: validateShoppingCategoryName(
            data.categoryName,
        ),
        date: data.date,
        deletedAtMs: data.deletedAt === null
            ? null
            : data.deletedAt.toMillis(),
        deletedBy: data.deletedBy,
    };
}

export function decodeShoppingItem(
    workspaceId: string,
    snapshot: DocumentSnapshot,
): ShoppingItem {
    const metadata = decodeMetadata(
        workspaceId,
        snapshot,
    );

    const data = snapshot.data()!;

    if (
        typeof data.listId !== "string" ||
        !recordIdPattern.test(data.listId) ||
        typeof data.name !== "string" ||
        typeof data.quantity !== "string" ||
        typeof data.updatedBy !== "string" ||
        !data.updatedBy ||
        !(data.updatedAt instanceof Timestamp)
    ) {
        throw new Error("Invalid shopping item.");
    }

    const item = validateShoppingItem({
        name: data.name,
        quantity: data.quantity,
    });

    validateShoppingItemStatus(data.status);

    return {
        ...metadata,
        listId: data.listId,
        name: item.name,
        quantity: item.quantity,
        status: data.status,
        updatedBy: data.updatedBy,
        updatedAtMs: data.updatedAt.toMillis(),
    };
}