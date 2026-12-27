import { useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import type { Workspace } from "./domain/models";

import {
  type LiveState,
  type MemberRecord,
} from "./workspace";

import {
  subscribeToMembers,
  subscribeToInvitations,
  type InvitationRecord,
} from "./workspaceAdmin";

import {
  createInvitation,
  removeMember,
  revokeInvitation,
} from "./invitations";

import { signOutAccount } from "./auth";
import { useAppTheme } from "./theme";
import appConfig from "../app.json";

interface Props {
  workspace: Workspace;
  membership: MemberRecord;
}

export default function FamilyScreen({
  workspace,
  membership,
}: Props) {
  const theme = useAppTheme();
  const owner = membership.role === "owner";

  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [members, setMembers] = useState<
    LiveState<readonly MemberRecord[]>
  >({ status: "checking" });

  const [invitations, setInvitations] = useState<
    LiveState<readonly InvitationRecord[]>
  >({ status: "checking" });

  useEffect(() => {
    if (!owner) return;

    const stopMembers = subscribeToMembers(
      workspace.id,
      setMembers,
    );

    const stopInvitations = subscribeToInvitations(
      workspace.id,
      setInvitations,
    );

    return () => {
      stopMembers();
      stopInvitations();
    };
  }, [owner, workspace.id]);

  async function perform(action: () => Promise<unknown>) {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      await action();
    } catch {
      setError("Unable to complete the request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function invite() {
    await perform(async () => {
      await createInvitation(email);
      setEmail("");
    });
  }

  function shareInvitation(invitation: InvitationRecord) {
    void perform(() =>
      Share.share({
        message:
          `Join ${workspace.name} in Personal Finance.\n` +
          `Sign in using ${invitation.email}.\n` +
          `Invitation code: ${invitation.id}`,
      }),
    );
  }

  function confirmRemoval(member: MemberRecord) {
    Alert.alert(
      "Remove family member?",
      `${member.email} will lose access to this workspace.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            void perform(() => removeMember(member.userId));
          },
        },
      ],
    );
  }

  const pending = invitations.status === "ready"
    ? invitations.data.filter((item) => item.status === "pending")
    : [];

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.heading, { color: theme.text }]}>
        {workspace.name}
      </Text>

      <Text style={[styles.secondary, { color: theme.secondaryText }]}>
        {owner ? "Workspace owner" : "Family member"}
      </Text>

      <Text style={[styles.secondary, { color: theme.secondaryText }]}>
        {membership.email}
      </Text>

      {!!error && (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.feedback, { color: theme.error }]}
        >
          {error}
        </Text>
      )}

      {owner && (
        <>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Family members
          </Text>

          {members.status === "checking" && (
            <ActivityIndicator color={theme.primary} />
          )}

          {members.status === "error" && (
            <Text style={{ color: theme.error }}>
              {members.message}
            </Text>
          )}

          {members.status === "ready" &&
            members.data.map((member) => (
              <View
                key={member.userId}
                style={[
                  styles.card,
                  { backgroundColor: theme.surface },
                ]}
              >
                <Text style={[styles.itemTitle, { color: theme.text }]}>
                  {member.email}
                </Text>

                <Text
                  style={[styles.secondary, { color: theme.secondaryText }]}
                >
                  {member.role === "owner" ? "Owner" : "Member"}
                </Text>

                {member.role === "member" && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => confirmRemoval(member)}
                    style={styles.link}
                  >
                    <Text style={{ color: theme.error }}>
                      Remove member
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}

          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Invite a family member
          </Text>

          <TextInput
            value={email}
            onChangeText={setEmail}
            editable={!busy}
            placeholder="Email address"
            placeholderTextColor={theme.secondaryText}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Family member email address"
            style={[
              styles.input,
              {
                backgroundColor: theme.surface,
                borderColor: theme.outline,
                color: theme.text,
              },
            ]}
          />

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={invite}
            style={[
              styles.button,
              {
                backgroundColor: theme.primary,
                opacity: busy ? 0.6 : 1,
              },
            ]}
          >
            <Text
              style={[styles.buttonText, { color: theme.onPrimary }]}
            >
              Generate invitation
            </Text>
          </Pressable>

          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Pending invitations
          </Text>

          {invitations.status === "checking" && (
            <ActivityIndicator color={theme.primary} />
          )}

          {invitations.status === "error" && (
            <Text style={{ color: theme.error }}>
              {invitations.message}
            </Text>
          )}

          {invitations.status === "ready" && pending.length === 0 && (
            <Text style={{ color: theme.secondaryText }}>
              No pending invitations.
            </Text>
          )}

          {pending.map((invitation) => {
            const expired = invitation.expiresAtMs <= Date.now();

            return (
              <View
                key={invitation.id}
                style={[
                  styles.card,
                  { backgroundColor: theme.surface },
                ]}
              >
                <Text
                  style={[styles.itemTitle, { color: theme.text }]}
                >
                  {invitation.email}
                </Text>

                <Text
                  selectable
                  style={[styles.code, { color: theme.primary }]}
                >
                  {invitation.id}
                </Text>

                <Text
                  style={[styles.secondary, { color: theme.secondaryText }]}
                >
                  {expired ? "Expired" : "Awaiting acceptance"}
                </Text>

                <View style={styles.actions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || expired}
                    onPress={() => shareInvitation(invitation)}
                    style={styles.link}
                  >
                    <Text
                      style={{
                        color: expired
                          ? theme.secondaryText
                          : theme.primary,
                      }}
                    >
                      Share code
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() =>
                      perform(() => revokeInvitation(invitation.id))
                    }
                    style={styles.link}
                  >
                    <Text style={{ color: theme.error }}>
                      Revoke
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => perform(signOutAccount)}
        style={[styles.link, { marginTop: 24 }]}
      >
        <Text style={[styles.buttonText, { color: theme.primary }]}>
          Sign out
        </Text>
      </Pressable>

      <View
        style={[
          styles.appInfo,
          { borderTopColor: theme.outline },
        ]}
      >
        <Text
          style={[
            styles.appName,
            { color: theme.text },
          ]}
        >
          {appConfig.expo.name}
        </Text>

        <Text
          style={[
            styles.appDetail,
            { color: theme.secondaryText },
          ]}
        >
          Version {appConfig.expo.version}
        </Text>

        <Text
          style={[
            styles.appDetail,
            { color: theme.secondaryText },
          ]}
        >
          Developed by Rabbi Nur
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingBottom: 32,
  },
  heading: {
    fontSize: 32,
    fontWeight: "500",
    marginBottom: 8,
  },
  secondary: {
    fontSize: 14,
    lineHeight: 21,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "500",
    marginTop: 28,
    marginBottom: 16,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 4,
  },
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  input: {
    minHeight: 56,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 12,
    fontSize: 16,
    marginBottom: 12,
  },
  button: {
    minHeight: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  code: {
    fontSize: 16,
    fontWeight: "500",
    marginVertical: 10,
  },
  actions: {
    flexDirection: "row",
    gap: 24,
    flexWrap: "wrap",
  },
  link: {
    minHeight: 48,
    justifyContent: "center",
  },
  appInfo: {
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 24,
    paddingTop: 20,
    gap: 4,
  },
  appName: {
    fontSize: 14,
    fontWeight: "500",
  },
  appDetail: {
    fontSize: 12,
    lineHeight: 18,
  },
  feedback: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 16,
  },
});