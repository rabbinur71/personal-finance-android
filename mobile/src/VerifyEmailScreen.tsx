import { useState } from "react";

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  refreshVerification,
  resendVerification,
  signOutAccount,
} from "./auth";

import { useAppTheme } from "./theme";

interface Props {
  email: string;
  onVerified: () => void;
}

export default function VerifyEmailScreen({
  email,
  onVerified,
}: Props) {
  const theme = useAppTheme();

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function perform(
    action: "verify" | "resend" | "signOut",
  ) {
    if (busy) return;

    setBusy(true);
    setMessage("");
    setError("");

    try {
      if (action === "verify") {
        if (await refreshVerification()) {
          onVerified();
        } else {
          setMessage("Your email address is not verified yet.");
        }
      } else if (action === "resend") {
        await resendVerification();
        setMessage("Verification email sent.");
      } else {
        await signOutAccount();
      }
    } catch {
      setError("Unable to complete the request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.content}>
        <Text style={[styles.heading, { color: theme.text }]}>
          Verify your email
        </Text>

        <Text style={[styles.body, { color: theme.secondaryText }]}>
          Open the verification link sent to your email address before
          accessing your family workspace.
        </Text>

        <Text style={[styles.email, { color: theme.text }]}>
          {email}
        </Text>

        {!!message && (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.feedback, { color: theme.secondaryText }]}
          >
            {message}
          </Text>
        )}

        {!!error && (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.feedback, { color: theme.error }]}
          >
            {error}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => perform("verify")}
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
              I've verified my email
            </Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => perform("resend")}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: theme.primary }]}>
            Resend verification email
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => perform("signOut")}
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
  body: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 16,
  },
  email: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 28,
  },
  feedback: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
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
});