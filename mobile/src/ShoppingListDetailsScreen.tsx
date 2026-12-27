import { useState } from "react";

import {
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import type {
    ShoppingItem,
    ShoppingList,
} from "./domain/shoppingModels";

import {
    summarizeShoppingList,
} from "./domain/shopping";

import {
    addShoppingItem,
    updateShoppingItem,
    setShoppingItemStatus,
    deleteShoppingItem,
    fulfillShoppingList,
    deleteShoppingList,
} from "./shoppingLists";

import { useAppTheme } from "./theme";

import {
    FeatureTitle,
    FeatureHeading,
    FeatureText,
    FeatureCard,
    FeatureInput,
    FeatureButton,
    FeatureError,
} from "./FeatureUI";

interface Props {
    workspaceId: string;
    list: ShoppingList;
    items: readonly ShoppingItem[];
    ready: boolean;
    onBack: () => void;
    onDeleted: () => void;
}

function displayDate(date: string): string {
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Dhaka",
    }).format(
        new Date(`${date}T12:00:00+06:00`),
    );
}

export default function ShoppingListDetailsScreen({
    workspaceId,
    list,
    items,
    ready,
    onBack,
    onDeleted,
}: Props) {
    const theme = useAppTheme();

    const listItems = items.filter(
        (item) => item.listId === list.id,
    );

    const summary = summarizeShoppingList(
        list,
        listItems,
    );

    const [formOpen, setFormOpen] =
        useState(listItems.length === 0);

    const [editingId, setEditingId] =
        useState<string | null>(null);

    const [name, setName] = useState("");
    const [quantity, setQuantity] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const disabled = busy || !ready;

    async function perform(
        operation: () => Promise<void>,
    ) {
        if (disabled) {
            return;
        }

        setError("");
        setBusy(true);

        try {
            await operation();
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Unable to update the shopping list.",
            );
        } finally {
            setBusy(false);
        }
    }

    function openAddForm() {
        setEditingId(null);
        setName("");
        setQuantity("");
        setError("");
        setFormOpen(true);
    }

    function openEditForm(item: ShoppingItem) {
        setEditingId(item.id);
        setName(item.name);
        setQuantity(item.quantity);
        setError("");
        setFormOpen(true);
    }

    function closeForm() {
        setFormOpen(false);
        setEditingId(null);
        setName("");
        setQuantity("");
        setError("");
    }

    function saveItem() {
        void perform(async () => {
            if (editingId) {
                await updateShoppingItem(
                    workspaceId,
                    editingId,
                    { name, quantity },
                );

                closeForm();
            } else {
                await addShoppingItem(
                    workspaceId,
                    list.id,
                    { name, quantity },
                );

                setName("");
                setQuantity("");
            }
        });
    }

    function confirmItemDeletion(item: ShoppingItem) {
        Alert.alert(
            "Delete item?",
            `Remove ${item.name} from this list?`,
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                        void perform(async () => {
                            await deleteShoppingItem(
                                workspaceId,
                                item.id,
                            );

                            if (editingId === item.id) {
                                closeForm();
                            }
                        });
                    },
                },
            ],
        );
    }

    function confirmFulfillment() {
        Alert.alert(
            "Fulfill shopping list",
            "How should the remaining pending items be recorded?",
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Not needed",
                    onPress: () => {
                        void perform(() =>
                            fulfillShoppingList(
                                workspaceId,
                                list.id,
                                "notNeeded",
                            ),
                        );
                    },
                },
                {
                    text: "Purchased",
                    onPress: () => {
                        void perform(() =>
                            fulfillShoppingList(
                                workspaceId,
                                list.id,
                                "purchased",
                            ),
                        );
                    },
                },
            ],
        );
    }

    function confirmListDeletion() {
        Alert.alert(
            "Delete shopping list?",
            "The entire list and its items will be deleted for all family members.",
            [
                {
                    text: "Cancel",
                    style: "cancel",
                },
                {
                    text: "Delete list",
                    style: "destructive",
                    onPress: () => {
                        void perform(async () => {
                            await deleteShoppingList(
                                workspaceId,
                                list.id,
                            );

                            onDeleted();
                        });
                    },
                },
            ],
        );
    }

    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.container}
        >
            <FeatureButton
                label="Back to shopping"
                variant="secondary"
                disabled={busy}
                onPress={onBack}
            />

            <FeatureTitle>
                {list.categoryName}
            </FeatureTitle>

            <FeatureText muted small>
                Created {displayDate(list.date)}
            </FeatureText>

            <FeatureCard>
                <View style={styles.row}>
                    <FeatureHeading>
                        {summary.status === "fulfilled"
                            ? "Fulfilled"
                            : "Active list"}
                    </FeatureHeading>

                    <FeatureText muted>
                        {summary.totalItems} items
                    </FeatureText>
                </View>

                <View style={styles.row}>
                    <FeatureText muted small>
                        {summary.pendingItems} pending
                    </FeatureText>

                    <FeatureText muted small>
                        {summary.purchasedItems} purchased
                    </FeatureText>

                    <FeatureText muted small>
                        {summary.notNeededItems} not needed
                    </FeatureText>
                </View>
            </FeatureCard>

            {!ready && (
                <FeatureText muted small>
                    Synchronizing...
                </FeatureText>
            )}

            <FeatureError message={error} />

            {!formOpen && (
                <FeatureButton
                    label="Add item"
                    disabled={disabled}
                    onPress={openAddForm}
                />
            )}

            {formOpen && (
                <FeatureCard>
                    <FeatureHeading>
                        {editingId ? "Edit item" : "Add item"}
                    </FeatureHeading>

                    <FeatureInput
                        label="Item name"
                        value={name}
                        maxLength={120}
                        editable={!busy}
                        onChangeText={setName}
                    />

                    <FeatureInput
                        label="Quantity"
                        placeholder="2 kg, 6 pieces..."
                        value={quantity}
                        maxLength={60}
                        editable={!busy}
                        onChangeText={setQuantity}
                    />

                    <FeatureButton
                        label={
                            busy
                                ? "Saving..."
                                : editingId
                                    ? "Save changes"
                                    : "Add to list"
                        }
                        disabled={disabled}
                        onPress={saveItem}
                    />

                    <FeatureButton
                        label={editingId ? "Cancel" : "Done"}
                        variant="secondary"
                        disabled={busy}
                        onPress={closeForm}
                    />
                </FeatureCard>
            )}

            {listItems.length === 0 && (
                <FeatureText muted>
                    No items added yet.
                </FeatureText>
            )}

            {listItems.map((item) => {
                const purchased =
                    item.status === "purchased";

                const notNeeded =
                    item.status === "notNeeded";

                return (
                    <FeatureCard key={item.id}>
                        <View style={styles.itemRow}>
                            <Pressable
                                accessibilityRole="checkbox"
                                accessibilityLabel={
                                    `Purchased: ${item.name}`
                                }
                                accessibilityState={{
                                    checked: purchased,
                                    disabled,
                                }}
                                disabled={disabled}
                                onPress={() => {
                                    void perform(() =>
                                        setShoppingItemStatus(
                                            workspaceId,
                                            item.id,
                                            purchased
                                                ? "pending"
                                                : "purchased",
                                        ),
                                    );
                                }}
                                style={styles.checkboxTarget}
                            >
                                <View
                                    style={[
                                        styles.checkbox,
                                        {
                                            backgroundColor: purchased
                                                ? theme.primary
                                                : "transparent",
                                            borderColor: purchased
                                                ? theme.primary
                                                : theme.outline,
                                        },
                                    ]}
                                >
                                    {purchased && (
                                        <Text
                                            style={{
                                                color: theme.onPrimary,
                                                fontWeight: "700",
                                            }}
                                        >
                                            ✓
                                        </Text>
                                    )}
                                </View>
                            </Pressable>

                            <View style={styles.itemContent}>
                                <Text
                                    style={[
                                        styles.itemName,
                                        {
                                            color: purchased || notNeeded
                                                ? theme.secondaryText
                                                : theme.text,
                                            textDecorationLine:
                                                purchased || notNeeded
                                                    ? "line-through"
                                                    : "none",
                                        },
                                    ]}
                                >
                                    {item.name}
                                </Text>

                                <FeatureText muted small>
                                    {item.quantity}
                                </FeatureText>
                            </View>

                            {notNeeded && (
                                <FeatureText muted small>
                                    Not needed
                                </FeatureText>
                            )}
                        </View>

                        <View style={styles.actions}>
                            <Pressable
                                accessibilityRole="button"
                                disabled={disabled}
                                onPress={() => openEditForm(item)}
                                style={styles.action}
                            >
                                <Text
                                    style={[
                                        styles.actionText,
                                        { color: theme.primary },
                                    ]}
                                >
                                    Edit
                                </Text>
                            </Pressable>

                            <Pressable
                                accessibilityRole="button"
                                disabled={disabled}
                                onPress={() => {
                                    void perform(() =>
                                        setShoppingItemStatus(
                                            workspaceId,
                                            item.id,
                                            notNeeded
                                                ? "pending"
                                                : "notNeeded",
                                        ),
                                    );
                                }}
                                style={styles.action}
                            >
                                <Text
                                    style={[
                                        styles.actionText,
                                        { color: theme.primary },
                                    ]}
                                >
                                    {notNeeded
                                        ? "Needed again"
                                        : "Not needed"}
                                </Text>
                            </Pressable>

                            <Pressable
                                accessibilityRole="button"
                                disabled={disabled}
                                onPress={() =>
                                    confirmItemDeletion(item)
                                }
                                style={styles.action}
                            >
                                <Text
                                    style={[
                                        styles.actionText,
                                        { color: theme.error },
                                    ]}
                                >
                                    Delete
                                </Text>
                            </Pressable>
                        </View>
                    </FeatureCard>
                );
            })}

            {summary.pendingItems > 0 && (
                <FeatureButton
                    label="Fulfill list"
                    disabled={disabled}
                    onPress={confirmFulfillment}
                />
            )}

            <FeatureButton
                label="Delete list"
                variant="danger"
                disabled={disabled}
                onPress={confirmListDeletion}
            />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 16,
        gap: 14,
        paddingBottom: 28,
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
    },
    itemRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    checkboxTarget: {
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    checkbox: {
        width: 22,
        height: 22,
        borderWidth: 1.5,
        borderRadius: 5,
        alignItems: "center",
        justifyContent: "center",
    },
    itemContent: {
        flex: 1,
        gap: 3,
    },
    itemName: {
        fontSize: 14,
        fontWeight: "600",
    },
    actions: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "flex-end",
        gap: 12,
    },
    action: {
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: 4,
    },
    actionText: {
        fontSize: 12,
        fontWeight: "500",
    },
});