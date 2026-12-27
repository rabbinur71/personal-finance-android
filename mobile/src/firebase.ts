import { getApp, getApps, initializeApp } from "firebase/app";

import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
} from "firebase/auth";

import { getFirestore } from "firebase/firestore";
import { secureAuthStorage } from "./secureStorage";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

for (const [key, value] of Object.entries(firebaseConfig)) {
  if (!value?.trim()) {
    throw new Error(`Missing Firebase configuration: ${key}`);
  }
}

const alreadyInitialized = getApps().length > 0;

export const firebaseApp = alreadyInitialized
  ? getApp()
  : initializeApp(firebaseConfig);

export const auth = alreadyInitialized
  ? getAuth(firebaseApp)
  : initializeAuth(firebaseApp, {
      persistence: getReactNativePersistence(secureAuthStorage),
    });

export const db = getFirestore(firebaseApp);