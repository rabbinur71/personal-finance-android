import {
    Timestamp,
    type DocumentSnapshot,
} from "firebase/firestore";

import type {
    Loan,
    LoanBase,
    LoanInstallment,
    LoanPayment,
} from "./domain/loanModels";

import { isLocalDate } from "./domain/dates";
import { isMoney, isPositiveMoney } from "./domain/money";
import {
    MAX_LOAN_INSTALLMENTS,
} from "./domain/loanCalculations";
import { isLoanDueTime } from "./domain/loanSchedule";

const recordIdPattern = /^[A-Za-z0-9]{20}$/;

export function decodeLoan(
    uid: string,
    snapshot: DocumentSnapshot,
): Loan {
    if (!snapshot.exists()) {
        throw new Error("Loan does not exist.");
    }

    const data = snapshot.data();

    if (
        data.id !== snapshot.id ||
        !recordIdPattern.test(snapshot.id) ||
        data.ownerUserId !== uid ||
        !isLocalDate(data.loanDate) ||
        !isPositiveMoney(data.principalAmount) ||
        !isPositiveMoney(data.totalRepayable) ||
        data.totalRepayable < data.principalAmount ||
        !Number.isSafeInteger(data.installmentCount) ||
        data.installmentCount < 1 ||
        data.installmentCount > MAX_LOAN_INSTALLMENTS ||
        ![
            "once", "daily", "weekly", "fortnightly",
            "monthly", "quarterly", "custom",
        ].includes(data.repaymentFrequency) ||
        !(data.createdAt instanceof Timestamp)
    ) {
        throw new Error("Invalid loan record.");
    }

    const base: LoanBase = {
        id: snapshot.id,
        ownerUserId: uid,
        createdAtMs: data.createdAt.toMillis(),
        loanDate: data.loanDate,
        principalAmount: data.principalAmount,
        totalRepayable: data.totalRepayable,
        installmentCount: data.installmentCount,
        repaymentFrequency: data.repaymentFrequency,
        ...(data.note !== undefined
            ? { note: data.note }
            : {}),
    };

    switch (data.type) {
        case "cash":
            if (
                data.direction !== "received" &&
                data.direction !== "provided"
            ) {
                throw new Error("Invalid cash loan direction.");
            }

            return {
                ...base,
                type: "cash",
                direction: data.direction,
                personName: data.personName,
                interest: data.interest,
            };

        case "mfs":
            if (data.direction !== "received") {
                throw new Error("Invalid MFS loan direction.");
            }

            return {
                ...base,
                type: "mfs",
                direction: "received",
                providerName: data.providerName,
                ...(data.interestAmount !== undefined
                    ? { interestAmount: data.interestAmount }
                    : {}),
                ...(data.chargesAmount !== undefined
                    ? { chargesAmount: data.chargesAmount }
                    : {}),
                ...(data.loanReference !== undefined
                    ? { loanReference: data.loanReference }
                    : {}),
            };

        case "bank":
            if (data.direction !== "received") {
                throw new Error("Invalid bank loan direction.");
            }

            return {
                ...base,
                type: "bank",
                direction: "received",
                bankName: data.bankName,
                loanProduct: data.loanProduct,
                ...(data.loanReference !== undefined
                    ? { loanReference: data.loanReference }
                    : {}),
                ...(data.interestRateBps !== undefined
                    ? { interestRateBps: data.interestRateBps }
                    : {}),
                ...(data.interestAmount !== undefined
                    ? { interestAmount: data.interestAmount }
                    : {}),
                ...(data.chargesAmount !== undefined
                    ? { chargesAmount: data.chargesAmount }
                    : {}),
                ...(data.tenureMonths !== undefined
                    ? { tenureMonths: data.tenureMonths }
                    : {}),
            };

        default:
            throw new Error("Unknown loan type.");
    }
}

export function decodeLoanInstallment(
    uid: string,
    snapshot: DocumentSnapshot,
): LoanInstallment {
    if (!snapshot.exists()) {
        throw new Error("Installment does not exist.");
    }

    const data = snapshot.data();

    if (
        data.id !== snapshot.id ||
        data.ownerUserId !== uid ||
        typeof data.loanId !== "string" ||
        !recordIdPattern.test(data.loanId) ||
        !Number.isSafeInteger(data.sequence) ||
        data.sequence < 1 ||
        data.sequence > MAX_LOAN_INSTALLMENTS ||
        snapshot.id !== `${data.loanId}_${data.sequence}` ||
        !isLocalDate(data.dueDate) ||
        (
            data.dueTime !== undefined &&
            (
                typeof data.dueTime !== "string" ||
                !isLoanDueTime(data.dueTime)
            )
        ) ||
        !isPositiveMoney(data.amount) ||
        !isMoney(data.paidAmount) ||
        data.paidAmount < 0 ||
        data.paidAmount > data.amount ||
        !(data.createdAt instanceof Timestamp)
    ) {
        throw new Error("Invalid loan installment record.");
    }

    if (
        (
            data.paidAmount === 0 &&
            data.lastPaymentId !== null
        ) ||
        (
            data.paidAmount > 0 &&
            (
                typeof data.lastPaymentId !== "string" ||
                !recordIdPattern.test(data.lastPaymentId)
            )
        )
    ) {
        throw new Error("Invalid installment payment reference.");
    }

    return {
        id: snapshot.id,
        ownerUserId: uid,
        loanId: data.loanId,
        sequence: data.sequence,
        dueDate: data.dueDate,
        ...(data.dueTime !== undefined
            ? { dueTime: data.dueTime }
            : {}),
        amount: data.amount,
        paidAmount: data.paidAmount,
        createdAtMs: data.createdAt.toMillis(),
    };
}

export function decodeLoanPayment(
    uid: string,
    snapshot: DocumentSnapshot,
): LoanPayment {
    if (!snapshot.exists()) {
        throw new Error("Loan payment does not exist.");
    }

    const data = snapshot.data();

    if (
        data.id !== snapshot.id ||
        !recordIdPattern.test(snapshot.id) ||
        data.ownerUserId !== uid ||
        typeof data.loanId !== "string" ||
        !recordIdPattern.test(data.loanId) ||
        typeof data.installmentId !== "string" ||
        !data.installmentId.startsWith(`${data.loanId}_`) ||
        !isLocalDate(data.date) ||
        !isPositiveMoney(data.amount) ||
        (
            data.note !== undefined &&
            (
                typeof data.note !== "string" ||
                data.note.trim().length === 0 ||
                data.note.length > 500
            )
        ) ||
        !(data.createdAt instanceof Timestamp)
    ) {
        throw new Error("Invalid loan payment record.");
    }

    return {
        id: snapshot.id,
        ownerUserId: uid,
        loanId: data.loanId,
        installmentId: data.installmentId,
        date: data.date,
        amount: data.amount,
        ...(data.note !== undefined
            ? { note: data.note }
            : {}),
        createdAtMs: data.createdAt.toMillis(),
    };
}