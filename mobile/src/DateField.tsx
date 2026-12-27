import {
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import {
    DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";

import type { LocalDate } from "./domain/models";
import { today } from "./domain/dates";
import { useAppTheme } from "./theme";

interface DateFieldProps {
    label: string;
    value: LocalDate;
    onChange: (value: LocalDate) => void;
    minimumDate?: LocalDate;
    maximumDate?: LocalDate;
    disabled?: boolean;
}

function toPickerDate(value: LocalDate): Date {
    return new Date(`${value}T12:00:00+06:00`);
}

export default function DateField({
    label,
    value,
    onChange,
    minimumDate,
    maximumDate,
    disabled = false,
}: DateFieldProps) {
    const theme = useAppTheme();

    const displayDate = new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Dhaka",
    }).format(toPickerDate(value));

    function openCalendar() {
        if (disabled) return;

        DateTimePickerAndroid.open({
            value: toPickerDate(value),
            mode: "date",
            display: "calendar",
            timeZoneName: "Asia/Dhaka",

            ...(minimumDate !== undefined
                ? { minimumDate: toPickerDate(minimumDate) }
                : {}),

            ...(maximumDate !== undefined
                ? { maximumDate: toPickerDate(maximumDate) }
                : {}),

            onChange: (event, selectedDate) => {
                if (event.type !== "set" || !selectedDate) {
                    return;
                }

                const selected = today(selectedDate);

                if (
                    (minimumDate && selected < minimumDate) ||
                    (maximumDate && selected > maximumDate)
                ) {
                    return;
                }

                onChange(selected);
            },
        });
    }

    return (
        <View style={styles.container}>
            <Text
                style={[
                    styles.label,
                    { color: theme.text },
                ]}
            >
                {label}
            </Text>

            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${displayDate}`}
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={openCalendar}
                style={[
                    styles.field,
                    {
                        backgroundColor: theme.surface,
                        borderColor: theme.outline,
                        opacity: disabled ? 0.6 : 1,
                    },
                ]}
            >
                <Text
                    style={[
                        styles.date,
                        { color: theme.text },
                    ]}
                >
                    {displayDate}
                </Text>

                <Text
                    style={[
                        styles.action,
                        { color: theme.primary },
                    ]}
                >
                    Select date
                </Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: "500",
        marginBottom: 8,
    },
    field: {
        minHeight: 56,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    date: {
        fontSize: 16,
        flex: 1,
    },
    action: {
        fontSize: 14,
        fontWeight: "500",
    },
});