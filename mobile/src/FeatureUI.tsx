import type { ReactNode } from "react";

import {
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
    type TextInputProps,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { useAppTheme } from "./theme";

export function FeatureTitle({
    children,
}: {
    children: ReactNode;
}) {
    const theme = useAppTheme();

    return (
        <Text style={[styles.title, { color: theme.text }]}>
            {children}
        </Text>
    );
}

export function FeatureHeading({
    children,
}: {
    children: ReactNode;
}) {
    const theme = useAppTheme();

    return (
        <Text style={[styles.heading, { color: theme.text }]}>
            {children}
        </Text>
    );
}

export function FeatureText({
    children,
    muted = false,
    small = false,
}: {
    children: ReactNode;
    muted?: boolean;
    small?: boolean;
}) {
    const theme = useAppTheme();

    return (
        <Text
            style={{
                color: muted
                    ? theme.secondaryText
                    : theme.text,
                fontSize: small ? 12 : 14,
            }}
        >
            {children}
        </Text>
    );
}

export function FeatureCard({
    children,
    style,
}: {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
}) {
    const theme = useAppTheme();

    return (
        <View
            style={[
                styles.card,
                { backgroundColor: theme.surface },
                style,
            ]}
        >
            {children}
        </View>
    );
}

interface FeatureInputProps extends TextInputProps {
    label: string;
}

export function FeatureInput({
    label,
    style,
    editable = true,
    ...props
}: FeatureInputProps) {
    const theme = useAppTheme();

    return (
        <View style={styles.fieldGroup}>
            <Text
                style={[
                    styles.label,
                    { color: theme.secondaryText },
                ]}
            >
                {label}
            </Text>

            <TextInput
                {...props}
                accessibilityLabel={label}
                editable={editable}
                placeholderTextColor={theme.secondaryText}
                style={[
                    styles.input,
                    {
                        color: theme.text,
                        backgroundColor: theme.surface,
                        borderColor: theme.outline,
                        opacity: editable ? 1 : 0.6,
                    },
                    style,
                ]}
            />
        </View>
    );
}

export function FeatureButton({
    label,
    onPress,
    disabled = false,
    variant = "primary",
}: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    variant?: "primary" | "secondary" | "danger";
}) {
    const theme = useAppTheme();

    const primary = variant === "primary";

    const color = primary
        ? theme.onPrimary
        : variant === "danger"
            ? theme.error
            : theme.primary;

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
                styles.button,
                {
                    backgroundColor: primary
                        ? theme.primary
                        : "transparent",
                    borderColor: primary
                        ? theme.primary
                        : color,
                    opacity: disabled
                        ? 0.5
                        : pressed
                            ? 0.75
                            : 1,
                },
            ]}
        >
            <Text
                style={[
                    styles.buttonText,
                    { color },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

interface ChoiceOption<T extends string> {
    readonly value: T;
    readonly label: string;
}

export function FeatureChoices<T extends string>({
    label,
    options,
    value,
    onChange,
    disabled = false,
}: {
    label: string;
    options: readonly ChoiceOption<T>[];
    value: T;
    onChange: (value: T) => void;
    disabled?: boolean;
}) {
    const theme = useAppTheme();

    return (
        <View style={styles.fieldGroup}>
            <Text
                style={[
                    styles.label,
                    { color: theme.secondaryText },
                ]}
            >
                {label}
            </Text>

            <View style={styles.choices}>
                {options.map((option) => {
                    const selected =
                        option.value === value;

                    return (
                        <Pressable
                            key={option.value}
                            accessibilityRole="radio"
                            accessibilityState={{
                                checked: selected,
                                disabled,
                            }}
                            disabled={disabled}
                            onPress={() =>
                                onChange(option.value)
                            }
                            style={[
                                styles.choice,
                                {
                                    backgroundColor: selected
                                        ? theme.primaryContainer
                                        : theme.surface,
                                    borderColor: selected
                                        ? theme.primary
                                        : theme.outline,
                                    opacity: disabled ? 0.6 : 1,
                                },
                            ]}
                        >
                            <Text
                                style={{
                                    fontSize: 13,
                                    fontWeight: "500",
                                    color: selected
                                        ? theme.onPrimaryContainer
                                        : theme.text,
                                }}
                            >
                                {option.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

export function FeatureError({
    message,
}: {
    message: string;
}) {
    const theme = useAppTheme();

    if (!message) {
        return null;
    }

    return (
        <Text
            accessibilityLiveRegion="polite"
            style={[
                styles.error,
                { color: theme.error },
            ]}
        >
            {message}
        </Text>
    );
}

const styles = StyleSheet.create({
    title: {
        fontSize: 26,
        fontWeight: "600",
    },
    heading: {
        fontSize: 18,
        fontWeight: "600",
    },
    card: {
        borderRadius: 14,
        padding: 14,
        gap: 10,
    },
    fieldGroup: {
        gap: 6,
    },
    label: {
        fontSize: 12,
        fontWeight: "500",
    },
    input: {
        minHeight: 46,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
    },
    button: {
        minHeight: 46,
        borderWidth: 1,
        borderRadius: 24,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    buttonText: {
        fontSize: 14,
        fontWeight: "600",
        textAlign: "center",
    },
    choices: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    choice: {
        minHeight: 44,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderRadius: 12,
        justifyContent: "center",
    },
    error: {
        fontSize: 13,
        fontWeight: "500",
    },
});