import { useEffect, useState } from "react";

import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useAppTheme } from "./theme";
import type { LiveState } from "./workspace";
import type { ShoppingCategory } from "./domain/shoppingModels";

import {
    summarizeShoppingLists,
    type ShoppingListSummary,
} from "./domain/shopping";

import {
    subscribeToShoppingData,
    createShoppingCategory,
    renameShoppingCategory,
    deleteShoppingCategory,
    createShoppingList,
    deleteShoppingList,
    type ShoppingData,
} from "./shoppingLists";

import ShoppingListDetailsScreen
    from "./ShoppingListDetailsScreen";

import {
    FeatureTitle,
    FeatureHeading,
    FeatureText,
    FeatureCard,
    FeatureInput,
    FeatureChoices,
    FeatureButton,
    FeatureError,
} from "./FeatureUI";

interface Props {
    workspaceId: string;
}

type ScreenMode =
    | "dashboard"
    | "categories"
    | "newList"
    | "details";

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

function ShoppingListCard({
    summary,
    onPress,
}: {
    summary: ShoppingListSummary;
    onPress: () => void;
}) {
    const theme = useAppTheme();

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={
                `Open ${summary.list.categoryName} shopping list`
            }
            onPress={onPress}
            style={({ pressed }) => ({
                opacity: pressed ? 0.75 : 1,
            })}
        >
            <FeatureCard>
                <View style={styles.row}>
                    <Text
                        style={[
                            styles.name,
                            { color: theme.text },
                        ]}
                    >
                        {summary.list.categoryName}
                    </Text>

                    <Text
                        style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color:
                                summary.status === "fulfilled"
                                    ? theme.success
                                    : theme.primary,
                        }}
                    >
                        {summary.status === "fulfilled"
                            ? "Fulfilled"
                            : "Active"}
                    </Text>
                </View>

                <FeatureText muted small>
                    {displayDate(summary.list.date)}
                </FeatureText>

                <View style={styles.row}>
                    <FeatureText muted small>
                        {summary.totalItems} items
                    </FeatureText>

                    <FeatureText muted small>
                        {summary.pendingItems} pending
                    </FeatureText>

                    <FeatureText muted small>
                        {summary.purchasedItems} purchased
                    </FeatureText>
                </View>
            </FeatureCard>
        </Pressable>
    );
}

export default function ShoppingScreen({
    workspaceId,
}: Props) {
    const theme = useAppTheme();

    const [state, setState] =
        useState<LiveState<ShoppingData>>({
            status: "checking",
        });

    const [confirmed, setConfirmed] =
        useState<ShoppingData | null>(null);

    const [mode, setMode] =
        useState<ScreenMode>("dashboard");

    const [selectedListId, setSelectedListId] =
        useState<string | null>(null);

    const [selectedCategoryId, setSelectedCategoryId] =
        useState("");

    const [editingCategoryId, setEditingCategoryId] =
        useState<string | null>(null);

    const [categoryName, setCategoryName] = useState("");

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        setConfirmed(null);
        setState({ status: "checking" });

        try {
            return subscribeToShoppingData(
                workspaceId,
                (next) => {
                    if (next.status === "ready") {
                        setConfirmed(next.data);
                    }

                    if (next.status === "error") {
                        setConfirmed(null);
                    }

                    setState(next);
                },
            );
        } catch {
            setState({
                status: "error",
                message: "Unable to access shopping lists.",
            });
        }
    }, [workspaceId, retry]);

    const ready = state.status === "ready";
    const disabled = busy || !ready;

    async function perform(
        operation: () => Promise<void>,
    ) {
        if (disabled) {
            return;
        }

        setBusy(true);
        setError("");

        try {
            await operation();
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Unable to update shopping data.",
            );
        } finally {
            setBusy(false);
        }
    }

    function navigate(next: ScreenMode) {
        setError("");
        setMode(next);
    }

    function openList(id: string) {
        setSelectedListId(id);
        navigate("details");
    }

    function backToDashboard() {
        setSelectedListId(null);
        navigate("dashboard");
    }

    function saveCategory() {
        void perform(async () => {
            if (editingCategoryId) {
                await renameShoppingCategory(
                    workspaceId,
                    editingCategoryId,
                    categoryName,
                );
            } else {
                await createShoppingCategory(
                    workspaceId,
                    categoryName,
                );
            }

            setCategoryName("");
            setEditingCategoryId(null);
        });
    }

    function confirmCategoryDeletion(
        category: ShoppingCategory,
    ) {
        Alert.alert(
            "Delete category?",
            "Existing shopping lists will retain their original category names.",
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
                            await deleteShoppingCategory(
                                workspaceId,
                                category.id,
                            );

                            if (
                                editingCategoryId === category.id
                            ) {
                                setEditingCategoryId(null);
                                setCategoryName("");
                            }
                        });
                    },
                },
            ],
        );
    }

    if (
        state.status === "error" ||
        confirmed === null
    ) {
        return (
            <View style={styles.loading}>
                {state.status === "error" ? (
                    <>
                        <FeatureError
                            message={state.message}
                        />

                        <FeatureButton
                            label="Retry"
                            variant="secondary"
                            onPress={() =>
                                setRetry((value) => value + 1)
                            }
                        />
                    </>
                ) : (
                    <>
                        <ActivityIndicator
                            color={theme.primary}
                        />

                        <FeatureText muted>
                            Loading shopping lists...
                        </FeatureText>
                    </>
                )}
            </View>
        );
    }

    if (mode === "details") {
        const selected = confirmed.lists.find(
            (list) => list.id === selectedListId,
        );

        if (!selected) {
            return (
                <View style={styles.loading}>
                    {!ready && (
                        <ActivityIndicator
                            color={theme.primary}
                        />
                    )}

                    <FeatureText muted>
                        {ready
                            ? "List is not currently available."
                            : "Loading shopping list..."}
                    </FeatureText>

                    <FeatureButton
                        label="Back to shopping"
                        variant="secondary"
                        onPress={backToDashboard}
                    />
                </View>
            );
        }

        return (
            <ShoppingListDetailsScreen
                key={selected.id}
                workspaceId={workspaceId}
                list={selected}
                items={confirmed.items}
                ready={ready}
                onBack={backToDashboard}
                onDeleted={backToDashboard}
            />
        );
    }

    if (mode === "categories") {
        return (
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.container}
            >
                <FeatureTitle>Shopping categories</FeatureTitle>

                <FeatureCard>
                    <FeatureHeading>
                        {editingCategoryId
                            ? "Rename category"
                            : "New category"}
                    </FeatureHeading>

                    <FeatureInput
                        label="Category name"
                        placeholder="Weekly Bazar"
                        value={categoryName}
                        maxLength={80}
                        editable={!busy}
                        onChangeText={setCategoryName}
                    />

                    <FeatureError message={error} />

                    <FeatureButton
                        label={
                            busy
                                ? "Saving..."
                                : editingCategoryId
                                    ? "Save changes"
                                    : "Add category"
                        }
                        disabled={disabled}
                        onPress={saveCategory}
                    />

                    {editingCategoryId && (
                        <FeatureButton
                            label="Cancel edit"
                            variant="secondary"
                            disabled={busy}
                            onPress={() => {
                                setEditingCategoryId(null);
                                setCategoryName("");
                                setError("");
                            }}
                        />
                    )}
                </FeatureCard>

                {confirmed.categories.map((category) => (
                    <FeatureCard key={category.id}>
                        <Text
                            style={[
                                styles.name,
                                { color: theme.text },
                            ]}
                        >
                            {category.name}
                        </Text>

                        <View style={styles.row}>
                            <View style={styles.action}>
                                <FeatureButton
                                    label="Rename"
                                    variant="secondary"
                                    disabled={disabled}
                                    onPress={() => {
                                        setEditingCategoryId(
                                            category.id,
                                        );

                                        setCategoryName(
                                            category.name,
                                        );

                                        setError("");
                                    }}
                                />
                            </View>

                            <View style={styles.action}>
                                <FeatureButton
                                    label="Delete"
                                    variant="danger"
                                    disabled={disabled}
                                    onPress={() =>
                                        confirmCategoryDeletion(
                                            category,
                                        )
                                    }
                                />
                            </View>
                        </View>
                    </FeatureCard>
                ))}

                <FeatureButton
                    label="Back to shopping"
                    variant="secondary"
                    disabled={busy}
                    onPress={backToDashboard}
                />
            </ScrollView>
        );
    }

    if (mode === "newList") {
        const validSelection =
            confirmed.categories.some(
                (category) =>
                    category.id === selectedCategoryId,
            );

        return (
            <ScrollView
                contentContainerStyle={styles.container}
            >
                <FeatureTitle>New shopping list</FeatureTitle>

                {confirmed.categories.length === 0 ? (
                    <>
                        <FeatureText muted>
                            Create a shopping category first.
                        </FeatureText>

                        <FeatureButton
                            label="Create category"
                            disabled={disabled}
                            onPress={() =>
                                navigate("categories")
                            }
                        />
                    </>
                ) : (
                    <FeatureChoices<string>
                        label="Select category"
                        value={selectedCategoryId}
                        options={confirmed.categories.map(
                            (category) => ({
                                value: category.id,
                                label: category.name,
                            }),
                        )}
                        disabled={disabled}
                        onChange={setSelectedCategoryId}
                    />
                )}

                <FeatureError message={error} />

                <FeatureButton
                    label={
                        busy
                            ? "Creating..."
                            : "Create shopping list"
                    }
                    disabled={
                        disabled || !validSelection
                    }
                    onPress={() => {
                        void perform(async () => {
                            const id =
                                await createShoppingList(
                                    workspaceId,
                                    selectedCategoryId,
                                );

                            openList(id);
                        });
                    }}
                />

                <FeatureButton
                    label="Cancel"
                    variant="secondary"
                    disabled={busy}
                    onPress={backToDashboard}
                />
            </ScrollView>
        );
    }

    const summaries = summarizeShoppingLists(
        confirmed.lists,
        confirmed.items,
    );

    const active = summaries.filter(
        (summary) => summary.status === "active",
    );

    const history = summaries.filter(
        (summary) => summary.status === "fulfilled",
    );

    return (
        <ScrollView
            contentContainerStyle={styles.container}
        >
            <FeatureTitle>Shopping</FeatureTitle>

            <FeatureText muted small>
                Shared with your family
            </FeatureText>

            {!ready && (
                <FeatureText muted small>
                    Synchronizing...
                </FeatureText>
            )}

            <View style={styles.row}>
                <View style={styles.action}>
                    <FeatureButton
                        label="New list"
                        disabled={disabled}
                        onPress={() => {
                            setSelectedCategoryId("");
                            navigate("newList");
                        }}
                    />
                </View>

                <View style={styles.action}>
                    <FeatureButton
                        label="Categories"
                        variant="secondary"
                        disabled={disabled}
                        onPress={() =>
                            navigate("categories")
                        }
                    />
                </View>
            </View>

            <FeatureError message={error} />

            {confirmed.pendingDeletions.map((list) => (
                <FeatureCard key={list.id}>
                    <FeatureText>
                        {list.categoryName}: deletion pending
                    </FeatureText>

                    <FeatureButton
                        label="Finish deletion"
                        variant="secondary"
                        disabled={disabled}
                        onPress={() => {
                            void perform(() =>
                                deleteShoppingList(
                                    workspaceId,
                                    list.id,
                                ),
                            );
                        }}
                    />
                </FeatureCard>
            ))}

            <FeatureHeading>
                Active lists
            </FeatureHeading>

            {active.length === 0 && (
                <FeatureText muted>
                    No active shopping lists.
                </FeatureText>
            )}

            {active.map((summary) => (
                <ShoppingListCard
                    key={summary.list.id}
                    summary={summary}
                    onPress={() =>
                        openList(summary.list.id)
                    }
                />
            ))}

            <FeatureHeading>
                Shopping history
            </FeatureHeading>

            {history.length === 0 && (
                <FeatureText muted>
                    No fulfilled shopping lists.
                </FeatureText>
            )}

            {history.map((summary) => (
                <ShoppingListCard
                    key={summary.list.id}
                    summary={summary}
                    onPress={() =>
                        openList(summary.list.id)
                    }
                />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        padding: 16,
        gap: 14,
        paddingBottom: 28,
    },
    loading: {
        flex: 1,
        padding: 24,
        gap: 16,
        alignItems: "center",
        justifyContent: "center",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },
    action: {
        flex: 1,
    },
    name: {
        flex: 1,
        fontSize: 14,
        fontWeight: "600",
    },
});