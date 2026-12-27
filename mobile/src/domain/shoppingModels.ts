import type {
  LocalDate,
  RecordMetadata,
} from "./models";

export type ShoppingItemStatus =
  | "pending"
  | "purchased"
  | "notNeeded";

export type ShoppingListStatus =
  | "active"
  | "fulfilled";

export interface ShoppingCategory
  extends RecordMetadata {
  readonly name: string;
}

export interface ShoppingList
  extends RecordMetadata {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly date: LocalDate;
}

export interface ShoppingItem
  extends RecordMetadata {
  readonly listId: string;
  readonly name: string;
  readonly quantity: string;
  readonly status: ShoppingItemStatus;
  readonly updatedBy: string;
  readonly updatedAtMs: number;
}