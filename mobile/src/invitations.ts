import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";

import { db } from "./firebase";
import { requireVerifiedUser } from "./workspace";

export async function createInvitation(
  inviteeEmail: string,
): Promise<string> {
  const user = requireVerifiedUser();
  const email = inviteeEmail.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid email address.");
  }

  if (email === user.email!.toLowerCase()) {
    throw new Error("You cannot invite yourself.");
  }

  const invitationRef = doc(collection(db, "invitations"));
  const membershipRef = doc(db, "memberships", user.uid);

  const expiresAt = Timestamp.fromMillis(
    Date.now() + 3 * 24 * 60 * 60 * 1000,
  );

  await runTransaction(db, async (transaction) => {
    const membership = await transaction.get(membershipRef);

    if (
      !membership.exists() ||
      membership.data().role !== "owner" ||
      membership.data().workspaceId !== user.uid
    ) {
      throw new Error("Only the workspace owner can invite members.");
    }

    transaction.set(invitationRef, {
      id: invitationRef.id,
      workspaceId: user.uid,
      email,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      expiresAt,
      status: "pending",
      acceptedBy: null,
      acceptedAt: null,
    });
  });

  return invitationRef.id;
}

export async function acceptInvitation(
  code: string,
): Promise<void> {
  const user = requireVerifiedUser();
  const inviteId = code.trim();

  if (!/^[A-Za-z0-9]{20}$/.test(inviteId)) {
    throw new Error("Invalid invitation code.");
  }

  const invitationRef = doc(db, "invitations", inviteId);
  const membershipRef = doc(db, "memberships", user.uid);

  await runTransaction(db, async (transaction) => {
    const membership = await transaction.get(membershipRef);

    if (membership.exists()) {
      throw new Error("You already belong to a workspace.");
    }

    const invitation = await transaction.get(invitationRef);

    if (!invitation.exists()) {
      throw new Error("Invitation not found.");
    }

    const data = invitation.data();

    if (
      data.status !== "pending" ||
      data.email !== user.email!.toLowerCase() ||
      typeof data.workspaceId !== "string"
    ) {
      throw new Error("This invitation is not available to you.");
    }

    transaction.set(membershipRef, {
      userId: user.uid,
      workspaceId: data.workspaceId,
      role: "member",
      email: user.email!.toLowerCase(),
      joinedAt: serverTimestamp(),
      inviteId,
    });

    transaction.update(invitationRef, {
      status: "accepted",
      acceptedBy: user.uid,
      acceptedAt: serverTimestamp(),
    });
  });
}

export async function revokeInvitation(
  inviteId: string,
): Promise<void> {
  const user = requireVerifiedUser();
  const invitationRef = doc(db, "invitations", inviteId);

  await runTransaction(db, async (transaction) => {
    const invitation = await transaction.get(invitationRef);

    if (
      !invitation.exists() ||
      invitation.data().workspaceId !== user.uid ||
      invitation.data().status !== "pending"
    ) {
      throw new Error("Invitation cannot be revoked.");
    }

    transaction.delete(invitationRef);
  });
}

export async function removeMember(
  memberUserId: string,
): Promise<void> {
  const user = requireVerifiedUser();
  const memberRef = doc(db, "memberships", memberUserId);

  await runTransaction(db, async (transaction) => {
    const member = await transaction.get(memberRef);

    if (
      !member.exists() ||
      member.data().workspaceId !== user.uid ||
      member.data().role !== "member"
    ) {
      throw new Error("Member cannot be removed.");
    }

    transaction.delete(memberRef);
  });
}