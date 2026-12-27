import * as SecureStore from "expo-secure-store";

function storageKey(key: string): string {
  const encoded = Array.from(key, (character) =>
    character.codePointAt(0)!.toString(16).padStart(6, "0"),
  ).join("");

  return `personalfinance.auth.${encoded}`;
}

const options: SecureStore.SecureStoreOptions = {
  keychainService: "personalfinance.auth",
  requireAuthentication: false,
};

export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(storageKey(key), options);
  },

  async setItem(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(storageKey(key), value, options);
  },

  async removeItem(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(storageKey(key), options);
  },
};