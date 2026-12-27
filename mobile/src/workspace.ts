import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type DocumentReference,
} from "firebase/firestore";

import { auth, db } from "./firebase";

import type {
  Workspace,
  WorkspaceMember,
} from "./domain/models";

export interface MemberRecord extends WorkspaceMember {
  readonly email: string;
  readonly inviteId: string | null;
}

export type LiveState<T> =
  | { status: "checking" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

export function requireVerifiedUser() {
  const user = auth.currentUser;

  if (!user || !user.email || !user.emailVerified) {
    throw new Error("A verified account is required.");
  }

  return user;
}

function watchRecord<T>(
  reference: DocumentReference,
  decode: (data: DocumentData) => T,
  listener: (state: LiveState<T | null>) => void,
): () => void {
  listener({ status: "checking" });

  return onSnapshot(
    reference,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (
        snapshot.metadata.fromCache ||
        snapshot.metadata.hasPendingWrites
      ) {
        listener({ status: "checking" });
        return;
      }

      try {
        listener({
          status: "ready",
          data: snapshot.exists()
            ? decode(snapshot.data())
            : null,
        });
      } catch {
        listener({
          status: "error",
          message: "Invalid workspace data.",
        });
      }
    },
    () => {
      listener({
        status: "error",
        message: "Unable to verify workspace access.",
      });
    },
  );
}

export function subscribeToMembership(
  userId: string,
  listener: (state: LiveState<MemberRecord | null>) => void,
): () => void {
  if (requireVerifiedUser().uid !== userId) {
    throw new Error("Invalid account identity.");
  }

  return watchRecord(
    doc(db, "memberships", userId),
    (data): MemberRecord => {
      if (
        data.userId !== userId ||
        typeof data.workspaceId !== "string" ||
        typeof data.email !== "string" ||
        (data.role !== "owner" && data.role !== "member") ||
        (data.inviteId !== null && typeof data.inviteId !== "string")
      ) {
        throw new Error("Invalid membership.");
      }

      return {
        userId: data.userId,
        workspaceId: data.workspaceId,
        role: data.role,
        email: data.email,
        inviteId: data.inviteId,
      };
    },
    listener,
  );
}

export function subscribeToWorkspace(
  workspaceId: string,
  listener: (state: LiveState<Workspace | null>) => void,
): () => void {
  requireVerifiedUser();

  return watchRecord(
    doc(db, "workspaces", workspaceId),
    (data): Workspace => {
      if (
        data.id !== workspaceId ||
        data.ownerUserId !== workspaceId ||
        typeof data.name !== "string" ||
        data.currency !== "BDT" ||
        data.timeZone !== "Asia/Dhaka"
      ) {
        throw new Error("Invalid workspace.");
      }

      return {
        id: data.id,
        name: data.name,
        ownerUserId: data.ownerUserId,
        currency: data.currency,
        timeZone: data.timeZone,
      };
    },
    listener,
  );
}

export async function createWorkspace(
  workspaceName: string,
): Promise<void> {
  const user = requireVerifiedUser();
  const name = workspaceName.trim();

  if (!name || name.length > 80) {
    throw new Error("Enter a valid workspace name.");
  }

  const workspaceRef = doc(db, "workspaces", user.uid);
  const membershipRef = doc(db, "memberships", user.uid);

  await runTransaction(db, async (transaction) => {
    const membership = await transaction.get(membershipRef);

    if (membership.exists()) {
      throw new Error("You already belong to a workspace.");
    }

    transaction.set(workspaceRef, {
      id: user.uid,
      name,
      ownerUserId: user.uid,
      currency: "BDT",
      timeZone: "Asia/Dhaka",
      createdAt: serverTimestamp(),
    });

    transaction.set(membershipRef, {
      userId: user.uid,
      workspaceId: user.uid,
      role: "owner",
      email: user.email!.toLowerCase(),
      joinedAt: serverTimestamp(),
      inviteId: null,
    });
  });
}