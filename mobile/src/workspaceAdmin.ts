import {
  collection,
  onSnapshot,
  query,
  Timestamp,
  where,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase/firestore";

import { db } from "./firebase";

import {
  requireVerifiedUser,
  type LiveState,
  type MemberRecord,
} from "./workspace";

export interface InvitationRecord {
  readonly id: string;
  readonly email: string;
  readonly status: "pending" | "accepted";
  readonly expiresAtMs: number;
  readonly acceptedBy: string | null;
}

function watchList<T>(
  source: Query,
  decode: (snapshot: QueryDocumentSnapshot) => T,
  listener: (state: LiveState<readonly T[]>) => void,
): () => void {
  listener({ status: "checking" });

  return onSnapshot(
    source,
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
          data: snapshot.docs.map(decode),
        });
      } catch {
        listener({
          status: "error",
          message: "Invalid workspace records.",
        });
      }
    },
    () => {
      listener({
        status: "error",
        message: "Unable to retrieve workspace records.",
      });
    },
  );
}

export function subscribeToMembers(
  workspaceId: string,
  listener: (state: LiveState<readonly MemberRecord[]>) => void,
): () => void {
  if (requireVerifiedUser().uid !== workspaceId) {
    throw new Error("Owner access required.");
  }

  const source = query(
    collection(db, "memberships"),
    where("workspaceId", "==", workspaceId),
  );

  return watchList(
    source,
    (snapshot): MemberRecord => {
      const data = snapshot.data();

      if (
        data.userId !== snapshot.id ||
        data.workspaceId !== workspaceId ||
        typeof data.email !== "string" ||
        (data.role !== "owner" && data.role !== "member") ||
        (data.inviteId !== null && typeof data.inviteId !== "string")
      ) {
        throw new Error("Invalid member record.");
      }

      return {
        userId: data.userId,
        workspaceId: data.workspaceId,
        email: data.email,
        role: data.role,
        inviteId: data.inviteId,
      };
    },
    listener,
  );
}

export function subscribeToInvitations(
  workspaceId: string,
  listener: (state: LiveState<readonly InvitationRecord[]>) => void,
): () => void {
  if (requireVerifiedUser().uid !== workspaceId) {
    throw new Error("Owner access required.");
  }

  const source = query(
    collection(db, "invitations"),
    where("workspaceId", "==", workspaceId),
  );

  return watchList(
    source,
    (snapshot): InvitationRecord => {
      const data = snapshot.data();

      if (
        data.id !== snapshot.id ||
        data.workspaceId !== workspaceId ||
        typeof data.email !== "string" ||
        !(data.expiresAt instanceof Timestamp) ||
        (data.status !== "pending" && data.status !== "accepted") ||
        (data.acceptedBy !== null &&
          typeof data.acceptedBy !== "string")
      ) {
        throw new Error("Invalid invitation record.");
      }

      return {
        id: snapshot.id,
        email: data.email,
        status: data.status,
        expiresAtMs: data.expiresAt.toMillis(),
        acceptedBy: data.acceptedBy,
      };
    },
    listener,
  );
}