import type {
  ShoppingCategory,
  ShoppingItem,
  ShoppingItemStatus,
  ShoppingList,
  ShoppingListStatus,
} from "./shoppingModels";
import { today } from "./dates";

export interface ShoppingItemInput {
  readonly name: string;
  readonly quantity: string;
}

export interface ShoppingListSummary {
  readonly list: ShoppingList;
  readonly status: ShoppingListStatus;
  readonly totalItems: number;
  readonly pendingItems: number;
  readonly purchasedItems: number;
  readonly notNeededItems: number;
}

function normalizeText(
  value: string,
  label: string,
  maxLength: number,
): string {
  const normalized = value.trim();

  if (
    normalized.length === 0 ||
    normalized.length > maxLength
  ) {
    throw new Error(`Invalid ${label}.`);
  }

  return normalized;
}

export function validateShoppingCategoryName(
  name: string,
): string {
  return normalizeText(name, "category name", 80);
}

export function validateShoppingItem(
  input: ShoppingItemInput,
): ShoppingItemInput {
  return {
    name: normalizeText(input.name, "item name", 120),
    quantity: normalizeText(input.quantity, "quantity", 60),
  };
}

export function validateShoppingItemStatus(
  status: ShoppingItemStatus,
): void {
  if (
    status !== "pending" &&
    status !== "purchased" &&
    status !== "notNeeded"
  ) {
    throw new Error("Invalid shopping item status.");
  }
}

export function prepareShoppingList(
  category: ShoppingCategory,
): Pick<
  ShoppingList,
  "categoryId" | "categoryName" | "date"
> {
  return {
    categoryId: category.id,
    categoryName: validateShoppingCategoryName(category.name),
    date: today(),
  };
}

export function summarizeShoppingList(
  list: ShoppingList,
  items: readonly ShoppingItem[],
): ShoppingListSummary {
  const listItems = items.filter(
    (item) =>
      item.listId === list.id &&
      item.workspaceId === list.workspaceId,
  );

  let pendingItems = 0;
  let purchasedItems = 0;
  let notNeededItems = 0;

  for (const item of listItems) {
    validateShoppingItemStatus(item.status);

    switch (item.status) {
      case "pending":
        pendingItems++;
        break;

      case "purchased":
        purchasedItems++;
        break;

      case "notNeeded":
        notNeededItems++;
        break;
    }
  }

  const totalItems = listItems.length;

  return {
    list,
    status: totalItems > 0 && pendingItems === 0
      ? "fulfilled"
      : "active",
    totalItems,
    pendingItems,
    purchasedItems,
    notNeededItems,
  };
}

export function summarizeShoppingLists(
  lists: readonly ShoppingList[],
  items: readonly ShoppingItem[],
): ShoppingListSummary[] {
  return lists
    .map((list) => summarizeShoppingList(list, items))
    .sort(
      (first, second) =>
        second.list.date.localeCompare(first.list.date) ||
        second.list.createdAtMs - first.list.createdAtMs,
    );
}

export function getPendingShoppingItems(
  list: ShoppingList,
  items: readonly ShoppingItem[],
): ShoppingItem[] {
  return items.filter(
    (item) =>
      item.listId === list.id &&
      item.workspaceId === list.workspaceId &&
      item.status === "pending",
  );
}