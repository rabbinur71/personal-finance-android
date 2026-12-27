import { useColorScheme } from "react-native";

export interface AppTheme {
  dark: boolean;
  background: string;
  surface: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  text: string;
  secondaryText: string;
  outline: string;
  error: string;
  success: string;
}

const lightTheme: AppTheme = {
  dark: false,
  background: "#F8F9FD",
  surface: "#FFFFFF",
  primary: "#305DA8",
  onPrimary: "#FFFFFF",
  primaryContainer: "#DCE7FF",
  onPrimaryContainer: "#102F62",
  text: "#191C20",
  secondaryText: "#545B66",
  outline: "#777E89",
  error: "#BA1A1A",
  success: "#246B45",
};

const darkTheme: AppTheme = {
  dark: true,
  background: "#111318",
  surface: "#1B1F26",
  primary: "#AAC7FF",
  onPrimary: "#002F65",
  primaryContainer: "#21477D",
  onPrimaryContainer: "#DCE7FF",
  text: "#E2E5ED",
  secondaryText: "#BBC2CE",
  outline: "#9299A5",
  error: "#FFB4AB",
  success: "#8FD5AA",
};

export function useAppTheme(): AppTheme {
  return useColorScheme() === "dark" ? darkTheme : lightTheme;
}