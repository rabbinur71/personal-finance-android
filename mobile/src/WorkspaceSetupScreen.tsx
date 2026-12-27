import { useState } from "react";

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { createWorkspace } from "./workspace";
import { acceptInvitation } from "./invitations";
import { signOutAccount } from "./auth";
import { useAppTheme } from "./theme";

export default function WorkspaceSetupScreen() {
  const theme = useAppTheme();

  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const creating = mode === "create";

  async function submit() {
    if (busy) return;

    setError("");

    if (creating && !name.trim()) {
      setError("Enter a workspace name.");
      return;
    }

    if (!creating && !/^[A-Za-z0-9]{20}$/.test(code.trim())) {
      setError("Enter a valid invitation code.");
      return;
    }

    setBusy(true);

    try {
      if (creating) {
        await createWorkspace(name);
      } else {
        await acceptInvitation(code);
      }
    } catch {
      setError(
        creating
          ? "Unable to create workspace. Please try again."
          : "Unable to join. Check your invitation code, email and expiry.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    try {
      await signOutAccount();
    } catch {
      setError("Unable to sign out. Please try again.");
    }
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.container}
    >
      <View style={styles.content}>
        <Text style={[styles.heading, { color: theme.text }]}>
          {creating ? "Create your workspace" : "Join a workspace"}
        </Text>

        <Text style={[styles.description, { color: theme.secondaryText }]}>
          {creating
            ? "Manage your personal and family finances together."
            : "Enter the invitation code shared by your family member."}
        </Text>

        <Text style={[styles.label, { color: theme.text }]}>
          {creating ? "Workspace name" : "Invitation code"}
        </Text>

        <TextInput
          value={creating ? name : code}
          onChangeText={creating ? setName : setCode}
          editable={!busy}
          maxLength={creating ? 80 : 20}
          autoCapitalize={creating ? "words" : "none"}
          autoCorrect={false}
          accessibilityLabel={
            creating ? "Workspace name" : "Invitation code"
          }
          style={[
            styles.input,
            {
              color: theme.text,
              backgroundColor: theme.surface,
              borderColor: theme.outline,
            },
          ]}
        />

        {!!error && (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.error, { color: theme.error }]}
          >
            {error}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={submit}
          style={[
            styles.button,
            {
              backgroundColor: theme.primary,
              opacity: busy ? 0.6 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text
              style={[styles.buttonText, { color: theme.onPrimary }]}
            >
              {creating ? "Create workspace" : "Join workspace"}
            </Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => {
            setMode(creating ? "join" : "create");
            setError("");
          }}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: theme.primary }]}>
            {creating
              ? "Join an existing workspace"
              : "Create a new workspace"}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={signOut}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: theme.primary }]}>
            Sign out
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
  },
  content: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  heading: {
    fontSize: 30,
    fontWeight: "500",
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 28,
  },
  label: {
    fontSize: 14,
    fontWeight: "500",
    marginBottom: 8,
  },
  input: {
    minHeight: 56,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    marginBottom: 20,
  },
  button: {
    minHeight: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  link: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  linkText: {
    fontSize: 14,
    fontWeight: "500",
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
});