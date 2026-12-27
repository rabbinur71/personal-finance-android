# Developer Guide

## 1. Development Environment

- Node.js 24
- pnpm 12
- Expo SDK 58
- Physical Android device with SDK-compatible Expo Go

Local development does not require Android Studio,
an emulator or a separate Gradle installation.

Unless otherwise specified, run commands from `mobile/`.

## 2. Project Setup

Install dependencies:

```powershell
pnpm install --frozen-lockfile
```

Create environment configuration files:

```powershell
Copy-Item ".env.example" ".env.local"
Copy-Item ".env.example" ".env.development.local"
```

Populate each file with its corresponding Firebase Web App
configuration.

## 3. Firebase Environments

Maintain two independent Firebase projects.

| Environment | Configuration | Purpose |
|---|---|---|
| Production | `.env.local` | Live application |
| Development | `.env.development.local` | Development and testing |

For each Firebase project:

1. Register a Web App.
2. Enable Email/Password authentication.
3. Set the minimum password length to 15 characters.
4. Enable email enumeration protection.
5. Create a Cloud Firestore database in production mode.
6. Publish the repository's `firestore.rules`.

Test new features and security rules in the development
environment before deploying them to production.

Never commit local environment files, account credentials,
service account keys or Android signing keys.

## 4. Run the Application

Verify the development project:

```powershell
node --env-file=.env.development.local -e "console.log(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID)"
```

Start Metro:

```powershell
pnpm exec expo start --go
```

Scan the QR code using Expo Go.

The development environment must use the test Firebase project,
not the production database.

## 5. Verification

### TypeScript

```powershell
pnpm exec tsc --noEmit
```

Expected: no errors.

### Domain Tests

```powershell
pnpm exec tsc -p tsconfig.domain-tests.json
```

```powershell
node --test domain.test.cjs loan-domain.test.cjs shopping-domain.test.cjs
```

| Test suite | Expected passes |
|---|---:|
| Core financial operations | 11 |
| Loan management | 12 |
| Shopping lists | 8 |
| Total | 31 |

### Firebase Security Tests

Run the loan and shopping security tests:

```powershell
.\run-feature-security-tests.ps1
```

Expected: 19 passing checks.

Prerequisites:

- Dedicated Firebase test project.
- Verified owner and member accounts.
- Both accounts linked to a test workspace.
- Current Firestore rules published in the test project.

The feature security tests validate the expected test project ID.
When using another test project, update the expected ID without
removing the safety check.

The original `run-security-tests.ps1` covers 11 core financial
security checks. It uses `.env.local` and requires prepared
budget, fixed payment and fund records.

Run the original script only in an isolated test configuration
where `.env.local` points to the test project.

Test credentials are entered locally and removed from the
temporary environment after execution.

**Never run security tests against production financial data.**

### Application Testing

Verify:

- Authentication and family permissions.
- Budget, fund, expense and report operations.
- Loan creation, installment schedules and repayments.
- Loan privacy between owner and member accounts.
- Shared shopping lists, item updates and fulfillment.
- Loading, validation and error states.
- Light and dark themes.

## 6. Project Structure

| Path | Purpose |
|---|---|
| `mobile/src/` | Application screens and Firebase services |
| `mobile/src/domain/` | Models, validation and calculations |
| `mobile/assets/` | Application icons and visual assets |
| `mobile/app.json` | App identity and Android configuration |
| `mobile/eas.json` | Cloud build configuration |
| `mobile/.env.example` | Firebase configuration template |
| `mobile/*.test.cjs` | Automated tests |
| `mobile/*.ps1` | Security test runners |
| `firestore.rules` | Server-side authorization and data validation |
| `docs/` | Project documentation |

## 7. Financial and Data Conventions

- Currency: BDT.
- Monetary values are stored as integer paisa.
- Calendar dates follow the Asia/Dhaka time zone.
- Weeks run from Saturday to Friday.
- Budgets and actual funds are independent.
- Fixed payments retain their original budget month.
- Variable expenses may use up to three funds atomically.
- Recorded expense and payment transactions are immutable.
- Loans are private to the individual account.
- Loan repayments do not automatically affect budgets or funds.
- Loan schedules support up to 480 installments.
- Shopping lists are shared within the family workspace.
- Shopping items contain quantities, not prices.

## 8. Development Workflow

1. Create a feature branch from `main`.
2. Implement the required changes.
3. Verify TypeScript and domain tests.
4. Publish updated rules to the test Firebase project.
5. Run applicable security tests.
6. Verify features using Expo Go.
7. Update version information and documentation.
8. Commit the verified changes.

Do not introduce unnecessary dependency upgrades.

## 9. Android Release Build

Android APKs are generated through Expo EAS Build.

### Release Preparation

- Update `version` and `android.versionCode` in `app.json`.
- Update version declarations and release documentation.
- Verify the production Firebase configuration.
- Ensure private files are excluded from version control.

Verify the production project:

```powershell
node --env-file=.env.local -e "console.log(process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID)"
```

### Cloud Build

```powershell
pnpm dlx eas-cli@28.5.0 login
```

```powershell
pnpm dlx eas-cli@28.5.0 env:push preview --path .env.local
```

Verify that the EAS preview environment contains the production
Firebase configuration before initiating the build.

```powershell
pnpm dlx eas-cli@28.5.0 build --platform android --profile preview
```

The build profile is defined in `eas.json`.

### Release Deployment

1. Verify the generated APK and its version.
2. Publish tested, backward-compatible Firestore rules to production.
3. Install the APK over the existing application.
4. Confirm that existing records and memberships remain intact.
5. Verify new capabilities.
6. Merge the accepted release into `main` and push to GitHub.

### Android Signing

- Reuse the original Android signing keystore.
- Preserve the existing Android package identifier.
- Increase the Android version code for each release.
- Keep signing credentials backed up outside the repository.
- Never uninstall the existing app merely to install an update.

## 10. Verification Status

- Core domain tests: 11/11 passed.
- Loan domain tests: 12/12 passed.
- Shopping domain tests: 8/8 passed.
- Core security tests: 11/11 passed during v0.1.0 development.
- Feature security tests: 19/19 passed.
- Owner and member behavior tested independently.
- Loan and shopping interface behavior verified.
- Simultaneous two-device synchronization testing remains pending.

---

**Developer:** Rabbi Nur