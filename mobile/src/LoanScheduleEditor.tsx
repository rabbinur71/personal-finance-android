import { useState } from "react";

import {
    StyleSheet,
    View,
} from "react-native";

import type { LocalDate } from "./domain/models";

import DateField from "./DateField";

import {
    FeatureButton,
    FeatureCard,
    FeatureHeading,
    FeatureInput,
    FeatureText,
} from "./FeatureUI";

export interface LoanScheduleRow {
    readonly dueDate: LocalDate;
    readonly dueTime: string;
    readonly amountText: string;
}

interface Props {
    rows: readonly LoanScheduleRow[];
    loanDate: LocalDate;
    allowTime: boolean;
    disabled: boolean;

    onDateChange: (
        index: number,
        value: LocalDate,
    ) => void;

    onTimeChange: (
        index: number,
        value: string,
    ) => void;

    onAmountChange: (
        index: number,
        value: string,
    ) => void;

    onAmountCommit?: (index: number) => void;
}

const PAGE_SIZE = 8;

export default function LoanScheduleEditor({
    rows,
    loanDate,
    allowTime,
    disabled,
    onDateChange,
    onTimeChange,
    onAmountChange,
    onAmountCommit,
}: Props) {
    const [page, setPage] = useState(0);

    const pageCount = Math.max(
        1,
        Math.ceil(rows.length / PAGE_SIZE),
    );

    const currentPage = Math.min(
        page,
        pageCount - 1,
    );

    const start = currentPage * PAGE_SIZE;

    if (rows.length === 0) {
        return null;
    }

    const visibleRows = rows.slice(
        start,
        start + PAGE_SIZE,
    );

    return (
        <View style={styles.container}>
            <FeatureHeading>
                Repayment schedule
            </FeatureHeading>

            <FeatureText muted small>
                {rows.length} installment(s)
            </FeatureText>

            {visibleRows.map((row, position) => {
                const index = start + position;

                return (
                    <FeatureCard key={index}>
                        <FeatureHeading>
                            Installment {index + 1}
                        </FeatureHeading>

                        <DateField
                            label="Payment date"
                            value={row.dueDate}
                            minimumDate={loanDate}
                            disabled={disabled}
                            onChange={(value) =>
                                onDateChange(index, value)
                            }
                        />

                        {allowTime && (
                            <FeatureInput
                                label="Scheduled time (optional)"
                                placeholder="HH:mm"
                                value={row.dueTime}
                                maxLength={5}
                                editable={!disabled}
                                onChangeText={(value) =>
                                    onTimeChange(index, value)
                                }
                            />
                        )}

                        <FeatureInput
                            label="Installment amount (BDT)"
                            value={row.amountText}
                            keyboardType="decimal-pad"
                            editable={!disabled}
                            onChangeText={(value) =>
                                onAmountChange(index, value)
                            }
                            onBlur={() =>
                                onAmountCommit?.(index)
                            }
                        />
                    </FeatureCard>
                );
            })}

            {pageCount > 1 && (
                <View style={styles.pagination}>
                    <View style={styles.control}>
                        <FeatureButton
                            label="Previous"
                            variant="secondary"
                            disabled={
                                disabled || currentPage === 0
                            }
                            onPress={() =>
                                setPage(currentPage - 1)
                            }
                        />
                    </View>

                    <FeatureText muted small>
                        {currentPage + 1} / {pageCount}
                    </FeatureText>

                    <View style={styles.control}>
                        <FeatureButton
                            label="Next"
                            variant="secondary"
                            disabled={
                                disabled ||
                                currentPage === pageCount - 1
                            }
                            onPress={() =>
                                setPage(currentPage + 1)
                            }
                        />
                    </View>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        gap: 12,
    },
    pagination: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    control: {
        flex: 1,
    },
});