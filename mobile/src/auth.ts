import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  onIdTokenChanged,
  reload,
  signOut,
  type User,
} from "firebase/auth";

import { auth } from "./firebase";

export async function registerAccount(
  email: string,
  password: string,
): Promise<void> {
  if (password.length < 15) {
    throw new Error("Password must contain at least 15 characters.");
  }

  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );

  await sendEmailVerification(credential.user);
}

export async function signInAccount(
  email: string,
  password: string,
): Promise<void> {
  await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );
}

export async function resendVerification(): Promise<void> {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("No authenticated user.");
  }

  if (!user.emailVerified) {
    await sendEmailVerification(user);
  }
}

export async function refreshVerification(): Promise<boolean> {
  const user = auth.currentUser;

  if (!user) {
    return false;
  }

  await reload(user);

  if (user.emailVerified) {
    await user.getIdToken(true);
  }

  return user.emailVerified;
}

export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAccount(
  listener: (user: User | null) => void,
): () => void {
  return onIdTokenChanged(auth, listener);
}