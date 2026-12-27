import { useEffect, useState } from "react";

import {
  ActivityIndicator,
  StyleSheet,
  View,
} from "react-native";

import { StatusBar } from "expo-status-bar";

import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";

import AuthScreen from "./src/AuthScreen";
import VerifyEmailScreen from "./src/VerifyEmailScreen";
import WorkspaceGate from "./src/WorkspaceGate";

import { subscribeToAccount } from "./src/auth";
import { useAppTheme } from "./src/theme";

interface Session {
  uid: string;
  email: string;
  verified: boolean;
}

export default function App() {
  const theme = useAppTheme();

  const [session, setSession] = useState<
    Session | null | undefined
  >(undefined);

  useEffect(() => {
    return subscribeToAccount((user) => {
      setSession(
        user
          ? {
              uid: user.uid,
              email: user.email ?? "",
              verified: user.emailVerified,
            }
          : null,
      );
    });
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={[
          styles.screen,
          { backgroundColor: theme.background },
        ]}
      >
        <StatusBar style={theme.dark ? "light" : "dark"} />

        {session === undefined ? (
          <View style={styles.center}>
            <ActivityIndicator
              size="large"
              color={theme.primary}
            />
          </View>
        ) : session === null ? (
          <AuthScreen />
        ) : !session.verified ? (
          <VerifyEmailScreen
            key={session.uid}
            email={session.email}
            onVerified={() =>
              setSession((current) =>
                current
                  ? { ...current, verified: true }
                  : current,
              )
            }
          />
        ) : (
          <WorkspaceGate
            key={session.uid}
            userId={session.uid}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});