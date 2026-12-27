# Personal Finance — Version 0.1.0 Capabilities

## 1. Platform

- Android application using React Native, Expo and Firebase.
- Currency: Bangladeshi Taka (BDT).
- Time zone: Asia/Dhaka.
- Reporting week: Saturday–Friday.
- Automatic light and dark themes.

## 2. Family Workspace

- Individual accounts with email verification.
- Shared family financial records.
- Email-bound, expiring invitations.
- Owner-controlled membership and budget management.
- Real-time data synchronization.

## 3. Monthly Budget

- Predefined fixed expense items and amounts.
- Lump-sum variable expense budget.
- Automatic monthly budget calculation.
- Budget revision, including additions, modifications and removal
  of unpaid fixed expenses.
- Paid fixed expense items are locked.

The budget represents planned spending, not available funds.

## 4. Fixed Expense Payments

- Select an unpaid fixed expense and payment date.
- Automatically retrieve the predefined payment amount.
- Record payments without selecting or deducting from a fund.
- Support late payments while retaining the original budget month.
- Track paid and pending expenses.
- Prevent duplicate payment records.

## 5. Fund Management

- Independent fund additions with date, amount and optional description.
- Individual fund utilization history and remaining balances.
- Combined available fund balance across all funds.
- Fund balances carry forward between reporting periods.

## 6. Variable Expenses

- Expense date, item name, amount and fund selection.
- Allocation across one or up to three independent funds.
- Automatic allocation with optional manual adjustment.
- Atomic expense recording and fund deduction.
- Prevention of insufficient-balance transactions.
- Preservation of individual fund and expense associations.

## 7. Reports

Daily, weekly and monthly reports provide:

- Actual fixed and variable expenses.
- Opening and closing variable fund balances.
- Funds added and utilized.
- Monthly budget fulfillment and remaining budget.
- Variable budget funding gap.
- Fixed expense payment status.
- Consolidated expense history with fund allocation details.

Actual expenditure is reported by payment date. Fixed budget
fulfillment is tracked against the original budget month.

## 8. Security and Data Integrity

- Verified account access and role-based authorization.
- Workspace-isolated Firestore security rules.
- Secure authentication session storage.
- Server-side transaction date and amount validation.
- Immutable completed payments, fund additions and expenses.
- Atomic fund balance updates.
- Integer-based monetary calculations.

## 9. Current Version Scope

- Online operation through Firebase.
- Maximum three fund sources per variable expense.
- Advance fixed payments are not supported.
- Completed-record correction workflows are not included.

## 10. Verification

- 11 domain tests passed.
- 11 Firebase security checks passed.
- Core workflows verified using owner and family member accounts.

Simultaneous two-device synchronization and standalone Android
installation remain release verification tasks.

**Developer:** Rabbi Nur