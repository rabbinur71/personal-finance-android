import { useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import type { Workspace } from "./domain/models";

import {
  subscribeToMembership,
  subscribeToWorkspace,
  type LiveState,
  type MemberRecord,
} from "./workspace";

import { signOutAccount } from "./auth";
import { useAppTheme } from "./theme";

import WorkspaceHome from "./WorkspaceHome";
import WorkspaceSetupScreen from "./WorkspaceSetupScreen";

function AccessStatus({
  message,
  loading,
  onRetry,
}: {
  message: string;
  loading: boolean;
  onRetry: () => void;
}) {
  const theme = useAppTheme();

  async function signOut() {
    try {
      await signOutAccount();
    } catch {
      Alert.alert("Unable to sign out", "Please try again.");
    }
  }

  return (
    <View style={styles.center}>
      {loading && (
        <ActivityIndicator size="large" color={theme.primary} />
      )}

      <Text style={[styles.message, { color: theme.secondaryText }]}>
        {message}
      </Text>

      {!loading && (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={styles.link}
        >
          <Text style={{ color: theme.primary }}>Try again</Text>
        </Pressable>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={signOut}
        style={styles.link}
      >
        <Text style={{ color: theme.primary }}>Sign out</Text>
      </Pressable>
    </View>
  );
}

function ActiveWorkspace({
  membership,
}: {
  membership: MemberRecord;
}) {
  const [state, setState] = useState<LiveState<Workspace | null>>({
    status: "checking",
  });

  const [retry, setRetry] = useState(0);

  useEffect(() => {
    try {
      return subscribeToWorkspace(
        membership.workspaceId,
        setState,
      );
    } catch {
      setState({
        status: "error",
        message: "Unable to verify workspace access.",
      });
    }
  }, [membership.workspaceId, retry]);

  if (state.status === "checking") {
    return (
      <AccessStatus
        message="Verifying workspace access..."
        loading
        onRetry={() => setRetry((value) => value + 1)}
      />
    );
  }

  if (state.status === "error" || state.data === null) {
    return (
      <AccessStatus
        message="Workspace access is unavailable."
        loading={false}
        onRetry={() => setRetry((value) => value + 1)}
      />
    );
  }

  return (
    <WorkspaceHome
      workspace={state.data}
      membership={membership}
    />
  );
}

export default function WorkspaceGate({
  userId,
}: {
  userId: string;
}) {
  const [state, setState] = useState<
    LiveState<MemberRecord | null>
  >({ status: "checking" });

  const [retry, setRetry] = useState(0);

  useEffect(() => {
    try {
      return subscribeToMembership(userId, setState);
    } catch {
      setState({
        status: "error",
        message: "Unable to verify membership.",
      });
    }
  }, [userId, retry]);

  if (state.status === "checking") {
    return (
      <AccessStatus
        message="Checking your membership..."
        loading
        onRetry={() => setRetry((value) => value + 1)}
      />
    );
  }

  if (state.status === "error") {
    return (
      <AccessStatus
        message={state.message}
        loading={false}
        onRetry={() => setRetry((value) => value + 1)}
      />
    );
  }

  if (state.data === null) {
    return <WorkspaceSetupScreen />;
  }

  return (
    <ActiveWorkspace
      key={state.data.workspaceId}
      membership={state.data}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  message: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
    marginVertical: 20,
  },
  link: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 20,
  },
});