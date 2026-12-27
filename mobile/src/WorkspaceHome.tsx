import { useState } from "react";

import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import type { Workspace } from "./domain/models";
import type { MemberRecord } from "./workspace";

import BudgetScreen from "./BudgetScreen";
import ExpensesScreen from "./ExpensesScreen";
import ReportsScreen from "./ReportsScreen";
import FamilyScreen from "./FamilyScreen";

import { useAppTheme } from "./theme";

type Tab = "budget" | "expenses" | "reports" | "family";

interface Props {
  workspace: Workspace;
  membership: MemberRecord;
}

export default function WorkspaceHome({
  workspace,
  membership,
}: Props) {
  const theme = useAppTheme();

  const [tab, setTab] = useState<Tab>("budget");
  const [expensesVisited, setExpensesVisited] = useState(false);
  const [reportsVisited, setReportsVisited] = useState(false);
  const [familyVisited, setFamilyVisited] = useState(false);

  const tabs: { id: Tab; label: string }[] = [
    { id: "budget", label: "Budget" },
    { id: "expenses", label: "Expenses" },
    { id: "reports", label: "Reports" },
    { id: "family", label: "Family" },
  ];

  function selectTab(next: Tab) {
    if (next === "expenses") {
      setExpensesVisited(true);
    }

    if (next === "reports") {
      setReportsVisited(true);
    }

    if (next === "family") {
      setFamilyVisited(true);
    }

    setTab(next);
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.content,
          { display: tab === "budget" ? "flex" : "none" },
        ]}
      >
        <BudgetScreen membership={membership} />
      </View>

      {expensesVisited && (
        <View
          style={[
            styles.content,
            { display: tab === "expenses" ? "flex" : "none" },
          ]}
        >
          <ExpensesScreen
            key={membership.workspaceId}
            membership={membership}
          />
        </View>
      )}

      {reportsVisited && (
        <View
          style={[
            styles.content,
            { display: tab === "reports" ? "flex" : "none" },
          ]}
        >
          <ReportsScreen
            key={membership.workspaceId}
            membership={membership}
          />
        </View>
      )}

      {familyVisited && (
        <View
          style={[
            styles.content,
            { display: tab === "family" ? "flex" : "none" },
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

          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => selectTab(item.id)}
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
                <Text
                  style={[
                    styles.tabLabel,
                    {
                      color: selected
                        ? theme.onPrimaryContainer
                        : theme.secondaryText,
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </View>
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
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  tab: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  tabIndicator: {
    maxWidth: "100%",
    minWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 24,
    alignItems: "center",
  },
  tabLabel: {
    fontSize: 14,
    fontWeight: "500",
  },
});
