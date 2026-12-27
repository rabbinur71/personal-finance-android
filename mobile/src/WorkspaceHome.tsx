import {
    useState,
    type ComponentProps,
} from "react";

import {
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import MaterialCommunityIcons
    from "@expo/vector-icons/MaterialCommunityIcons";

import type { Workspace } from "./domain/models";
import type { MemberRecord } from "./workspace";

import BudgetScreen from "./BudgetScreen";
import ExpensesScreen from "./ExpensesScreen";
import LoansScreen from "./LoansScreen";
import ShoppingScreen from "./ShoppingScreen";
import ReportsScreen from "./ReportsScreen";
import FamilyScreen from "./FamilyScreen";

import { useAppTheme } from "./theme";

type Tab =
    | "budget"
    | "expenses"
    | "loans"
    | "shopping"
    | "reports"
    | "family";

type IconName =
    ComponentProps<typeof MaterialCommunityIcons>["name"];

interface Props {
    workspace: Workspace;
    membership: MemberRecord;
}

const tabs: readonly {
    id: Tab;
    label: string;
    icon: IconName;
}[] = [
    {
        id: "budget",
        label: "Budget",
        icon: "wallet-outline",
    },
    {
        id: "expenses",
        label: "Expenses",
        icon: "receipt-text-outline",
    },
    {
        id: "loans",
        label: "Loans",
        icon: "bank-outline",
    },
    {
        id: "shopping",
        label: "Shopping",
        icon: "cart-outline",
    },
    {
        id: "reports",
        label: "Reports",
        icon: "chart-bar",
    },
    {
        id: "family",
        label: "Family",
        icon: "account-group-outline",
    },
];

export default function WorkspaceHome({
    workspace,
    membership,
}: Props) {
    const theme = useAppTheme();

    const [tab, setTab] = useState<Tab>("budget");

    const [visited, setVisited] = useState<Set<Tab>>(
        () => new Set<Tab>(["budget"]),
    );

    function selectTab(next: Tab) {
        setVisited((current) => {
            if (current.has(next)) {
                return current;
            }

            return new Set([...current, next]);
        });

        setTab(next);
    }

    return (
        <View style={styles.container}>
            <View
                style={[
                    styles.content,
                    {
                        display:
                            tab === "budget"
                                ? "flex"
                                : "none",
                    },
                ]}
            >
                <BudgetScreen
                    membership={membership}
                />
            </View>

            {visited.has("expenses") && (
                <View
                    style={[
                        styles.content,
                        {
                            display:
                                tab === "expenses"
                                    ? "flex"
                                    : "none",
                        },
                    ]}
                >
                    <ExpensesScreen
                        key={membership.workspaceId}
                        membership={membership}
                    />
                </View>
            )}

            {visited.has("loans") && (
                <View
                    style={[
                        styles.content,
                        {
                            display:
                                tab === "loans"
                                    ? "flex"
                                    : "none",
                        },
                    ]}
                >
                    <LoansScreen
                        key={membership.userId}
                    />
                </View>
            )}

            {visited.has("shopping") && (
                <View
                    style={[
                        styles.content,
                        {
                            display:
                                tab === "shopping"
                                    ? "flex"
                                    : "none",
                        },
                    ]}
                >
                    <ShoppingScreen
                        key={membership.workspaceId}
                        workspaceId={membership.workspaceId}
                    />
                </View>
            )}

            {visited.has("reports") && (
                <View
                    style={[
                        styles.content,
                        {
                            display:
                                tab === "reports"
                                    ? "flex"
                                    : "none",
                        },
                    ]}
                >
                    <ReportsScreen
                        key={membership.workspaceId}
                        membership={membership}
                    />
                </View>
            )}

            {visited.has("family") && (
                <View
                    style={[
                        styles.content,
                        {
                            display:
                                tab === "family"
                                    ? "flex"
                                    : "none",
                        },
                    ]}
                >
                    <FamilyScreen
                        workspace={workspace}
                        membership={membership}
                    />
                </View>
            )}

            <View
                style={[
                    styles.navigation,
                    {
                        backgroundColor: theme.surface,
                        borderTopColor: theme.outline,
                    },
                ]}
            >
                {tabs.map((item) => {
                    const selected = tab === item.id;

                    const color = selected
                        ? theme.onPrimaryContainer
                        : theme.secondaryText;

                    return (
                        <Pressable
                            key={item.id}
                            accessibilityRole="tab"
                            accessibilityLabel={item.label}
                            accessibilityState={{
                                selected,
                            }}
                            onPress={() =>
                                selectTab(item.id)
                            }
                            style={styles.tab}
                        >
                            <View
                                style={[
                                    styles.tabIndicator,
                                    {
                                        backgroundColor: selected
                                            ? theme.primaryContainer
                                            : "transparent",
                                    },
                                ]}
                            >
                                <MaterialCommunityIcons
                                    name={item.icon}
                                    size={24}
                                    color={color}
                                />
                            </View>

                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.tabLabel,
                                    { color },
                                ]}
                            >
                                {item.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        flex: 1,
    },
    navigation: {
        flexDirection: "row",
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: 4,
        paddingVertical: 6,
    },
    tab: {
        flex: 1,
        minWidth: 0,
        minHeight: 54,
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
    },
    tabIndicator: {
        width: 44,
        height: 32,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
    },
    tabLabel: {
        fontSize: 10,
        fontWeight: "500",
        textAlign: "center",
    },
});