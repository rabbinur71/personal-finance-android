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

import {
  registerAccount,
  resetPassword,
  signInAccount,
} from "./auth";

import { useAppTheme } from "./theme";

type Mode = "signIn" | "register" | "reset";

export default function AuthScreen() {
  const theme = useAppTheme();

  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const heading = {
    signIn: "Sign in",
    register: "Create account",
    reset: "Reset password",
  }[mode];

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
    setConfirmation("");
  }

  async function submit() {
    if (busy) return;

    setError("");
    setMessage("");

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    if (mode !== "reset" && !password) {
      setError("Enter your password.");
      return;
    }

    if (mode === "register") {
      if (password.length < 15) {
        setError("Use at least 15 characters.");
        return;
      }

      if (password !== confirmation) {
        setError("Passwords do not match.");
        return;
      }
    }

    setBusy(true);

    try {
      if (mode === "register") {
        await registerAccount(email, password);
      } else if (mode === "signIn") {
        await signInAccount(email, password);
      } else {
        await resetPassword(email);

        setMessage(
          "If this email is registered, password reset instructions will be sent.",
        );
      }
    } catch {
      setError(
        mode === "signIn"
          ? "Unable to sign in. Check your credentials and try again."
          : "Unable to complete the request. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.container}
      style={{ backgroundColor: theme.background }}
    >
      <View style={styles.form}>
        <Text style={[styles.brand, { color: theme.primary }]}>
          Personal Finance
        </Text>

        <Text style={[styles.heading, { color: theme.text }]}>
          {heading}
        </Text>

        <Text style={[styles.label, { color: theme.text }]}>
          Email address
        </Text>

        <TextInput
          value={email}
          onChangeText={setEmail}
          editable={!busy}
          keyboardType="email-address"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Email address"
          style={[
            styles.input,
            {
              color: theme.text,
              borderColor: theme.outline,
              backgroundColor: theme.surface,
            },
          ]}
        />

        {mode !== "reset" && (
          <>
            <Text style={[styles.label, { color: theme.text }]}>
              Password
            </Text>

            <TextInput
              value={password}
              onChangeText={setPassword}
              editable={!busy}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={
                mode === "register"
                  ? "new-password"
                  : "current-password"
              }
              accessibilityLabel="Password"
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.outline,
                  backgroundColor: theme.surface,
                },
              ]}
            />
          </>
        )}

        {mode === "register" && (
          <>
            <Text
              style={[styles.hint, { color: theme.secondaryText }]}
            >
              Use at least 15 characters.
            </Text>

            <Text style={[styles.label, { color: theme.text }]}>
              Confirm password
            </Text>

            <TextInput
              value={confirmation}
              onChangeText={setConfirmation}
              editable={!busy}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Confirm password"
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.outline,
                  backgroundColor: theme.surface,
                },
              ]}
            />
          </>
        )}

        {!!error && (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.feedback, { color: theme.error }]}
          >
            {error}
          </Text>
        )}

        {!!message && (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.feedback, { color: theme.success }]}
          >
            {message}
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
              {heading}
            </Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() =>
            changeMode(mode === "signIn" ? "register" : "signIn")
          }
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: theme.primary }]}>
            {mode === "signIn"
              ? "Create an account"
              : "Back to sign in"}
          </Text>
        </Pressable>

        {mode === "signIn" && (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => changeMode("reset")}
            style={styles.link}
          >
            <Text style={[styles.linkText, { color: theme.primary }]}>
              Forgot password?
            </Text>
          </Pressable>
        )}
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
  form: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  brand: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 24,
  },
  heading: {
    fontSize: 32,
    fontWeight: "500",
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
  hint: {
    fontSize: 13,
    marginTop: -12,
    marginBottom: 20,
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
    marginTop: 8,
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