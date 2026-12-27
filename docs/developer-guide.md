# Developer Guide

## 1. Development Environment

- Node.js 24
- pnpm 12
- Expo SDK 58
- Physical Android device with Expo Go

Local development does not require Android Studio, an emulator
or a separate Gradle installation.

## 2. Project Setup

From the repository root:

```powershell
pnpm --dir mobile install --frozen-lockfile
```

Create the local environment configuration:

```powershell
Copy-Item "mobile\.env.example" "mobile\.env.local"
```

Populate `.env.local` with the Firebase Web App configuration.

## 3. Firebase Setup

1. Create a Firebase project and register a Web App.
2. Enable Email/Password authentication.
3. Configure a minimum password length of 15 characters.
4. Enable email enumeration protection.
5. Create a Cloud Firestore database in production mode.
6. Publish the repository's `firestore.rules`.

Never commit local environment files, account credentials,
service account keys or Android signing keys.

## 4. Run the Application

```powershell
pnpm --dir mobile exec expo start --go
```

Scan the QR code using Expo Go on the Android device.

## 5. Verification

### TypeScript

```powershell
pnpm --dir mobile exec tsc --noEmit
```

### Domain Tests

```powershell
pnpm --dir mobile exec tsc -p tsconfig.domain-tests.json
node --test "mobile\domain.test.cjs"
```

Expected: 11 passing tests.

### Firebase Security Tests

```powershell
.\mobile\run-security-tests.ps1
```

Expected: 11 passing security checks.

Use a dedicated test workspace with verified owner and member
accounts, a December 2026 budget, a paid fixed expense and a
fund with available balance.

Credentials are entered locally and removed from the temporary
environment after execution.

**Do not run these security tests against real financial data.**

## 6. Project Structure

| Path | Purpose |
|---|---|
| `mobile/src/` | Application screens and Firebase services |
| `mobile/src/domain/` | Financial models, validation and calculations |
| `mobile/assets/` | Application icons and visual assets |
| `mobile/app.json` | App identity, version and Android configuration |
| `mobile/.env.example` | Firebase configuration template |
| `firestore.rules` | Server-side authorization and data integrity |
| `docs/` | Project documentation |

## 7. Financial Conventions

- Monetary values are stored as integer paisa.
- All calendar dates follow the Asia/Dhaka time zone.
- Weeks run from Saturday to Friday.
- Fixed payments retain their original budget month.
- Variable expenses may use up to three independent funds atomically.
- Completed payments and expense records are immutable.

## 8. Android Release Build

Android APKs are generated using Expo EAS Build in the cloud.
No local Gradle build is required.

Run the following commands from `mobile/`:

```powershell
pnpm dlx eas-cli@28.5.0 login
pnpm dlx eas-cli@28.5.0 env:push preview --path .env.local
pnpm dlx eas-cli@28.5.0 build --platform android --profile preview
```

The build profile is defined in `eas.json`.

For subsequent releases:

- Update the version and Android version code in `app.json`.
- Reuse the original Android signing keystore.
- Keep signing credentials and `.env.local` outside version control.
- Download and verify the generated APK on a physical device.

Version 0.1.0 was successfully built and verified on Android.
Owner and member access were tested independently.
Simultaneous two-device synchronization testing remains pending.

---

**Developer:** Rabbi Nur