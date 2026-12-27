const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  validateShoppingCategoryName,
  validateShoppingItem,
  validateShoppingItemStatus,
  prepareShoppingList,
  summarizeShoppingList,
  summarizeShoppingLists,
  getPendingShoppingItems,
} = require("./node_modules/.cache/personal-finance/domain/shopping.js");

const category = {
  id: "category-1",
  workspaceId: "family-1",
  createdBy: "user-1",
  createdAtMs: 0,
  name: "Weekly Bazar",
};

const list = {
  id: "list-1",
  workspaceId: "family-1",
  createdBy: "user-1",
  createdAtMs: 100,
  categoryId: category.id,
  categoryName: category.name,
  date: "2026-12-27",
};

const item = (id, status, changes = {}) => ({
  id,
  workspaceId: list.workspaceId,
  createdBy: "user-1",
  createdAtMs: 100,
  listId: list.id,
  name: "Rice",
  quantity: "2 kg",
  status,
  updatedBy: "user-1",
  updatedAtMs: 100,
  ...changes,
});

test("Shopping category name validation", () => {
  assert.equal(
    validateShoppingCategoryName(" Weekly Bazar "),
    "Weekly Bazar",
  );

  assert.throws(() => validateShoppingCategoryName(""));
  assert.throws(() =>
    validateShoppingCategoryName("a".repeat(81)),
  );
});

test("Shopping item name and quantity validation", () => {
  assert.deepEqual(
    validateShoppingItem({
      name: " Rice ",
      quantity: " 2 kg ",
    }),
    {
      name: "Rice",
      quantity: "2 kg",
    },
  );

  assert.throws(() =>
    validateShoppingItem({ name: "", quantity: "2 kg" }),
  );

  assert.throws(() =>
    validateShoppingItem({ name: "Rice", quantity: "" }),
  );
});

test("Shopping item status validation", () => {
  for (const status of [
    "pending",
    "purchased",
    "notNeeded",
  ]) {
    assert.doesNotThrow(() =>
      validateShoppingItemStatus(status),
    );
  }

  assert.throws(() =>
    validateShoppingItemStatus("unknown"),
  );
});

test("List creation preserves category identity and name", () => {
  const prepared = prepareShoppingList(category);

  assert.equal(prepared.categoryId, category.id);
  assert.equal(prepared.categoryName, category.name);
  assert.match(prepared.date, /^\d{4}-\d{2}-\d{2}$/);
});

test("Active shopping list tracks item statuses", () => {
  const summary = summarizeShoppingList(list, [
    item("1", "pending"),
    item("2", "purchased"),
    item("3", "notNeeded"),
  ]);

  assert.equal(summary.status, "active");
  assert.equal(summary.totalItems, 3);
  assert.equal(summary.pendingItems, 1);
  assert.equal(summary.purchasedItems, 1);
  assert.equal(summary.notNeededItems, 1);
});

test("List fulfillment requires all items to be resolved", () => {
  const summary = summarizeShoppingList(list, [
    item("1", "purchased"),
    item("2", "notNeeded"),
  ]);

  assert.equal(summary.status, "fulfilled");
  assert.equal(summary.pendingItems, 0);

  assert.equal(
    summarizeShoppingList(list, []).status,
    "active",
  );
});

test("Items from other lists or workspaces are excluded", () => {
  const items = [
    item("1", "pending"),
    item("2", "pending", { listId: "list-2" }),
    item("3", "pending", { workspaceId: "family-2" }),
    item("4", "purchased"),
  ];

  const summary = summarizeShoppingList(list, items);

  assert.equal(summary.totalItems, 2);

  assert.deepEqual(
    getPendingShoppingItems(list, items).map(
      (entry) => entry.id,
    ),
    ["1"],
  );
});

test("Recent shopping lists appear first", () => {
  const older = {
    ...list,
    id: "older-list",
    date: "2026-12-26",
  };

  const newer = {
    ...list,
    id: "newer-list",
    createdAtMs: 200,
  };

  const summaries = summarizeShoppingLists(
    [older, list, newer],
    [],
  );

  assert.deepEqual(
    summaries.map((entry) => entry.list.id),
    ["newer-list", "list-1", "older-list"],
  );
});