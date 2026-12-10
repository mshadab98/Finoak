# Finoak — Virtual Banking Sandbox (Flutter app)

Mobile app for Finoak, a **virtual banking sandbox** that runs on virtual money only. Only dummy KYC is supported, and no real funds are used.

## Run

```bash
# 1. Start the backend first (port 4000). See ../backend
# 2. Then run the app:
flutter pub get
flutter run                      # Android emulator → http://10.0.2.2:4000, iOS simulator → http://localhost:4000
flutter run --dart-define=API_BASE_URL=https://api.example.com/api/v1   # any other backend
```

## Tests

```bash
flutter analyze
flutter test                                  # unit + widget tests
LIVE_API=1 flutter test test/live_api_test.dart   # every API, against the real local backend
```

## What's inside

| Area | Screens | Backend APIs |
|---|---|---|
| Auth | Welcome, Sign in, Two-step code / recovery code, Open account, App lock | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me` |
| Home | Greeting, ledger card, identity status, protection score | `/users/me/kyc`, `/users/me/mfa` |
| Identity (KYC) | Status with stamp and timeline, 3-step filing with upload progress | `GET/POST /users/me/kyc` |
| Security | Two-step setup (QR, key, open app), recovery codes, turn off, devices, password | `/users/me/mfa/*`, `/users/me/sessions/*`, `/users/me/password` |
| Profile | Name edit, details, sign out | `PATCH /users/me` |

The admin APIs (`/admin/*`) are not in this app. They belong to the separate Super Admin portal (see `PORTALS.md`), so admin features never ship inside the customer app.

## Security

- The access token is kept **in memory only**. The refresh token is stored in the iOS Keychain / Android Keystore (`flutter_secure_storage`) and is never written to plain storage.
- **One refresh at a time.** When many requests get a 401 at once, they share a single refresh. This matters because the backend treats reuse of an old refresh token as theft and revokes that whole sign-in family.
- **Optional app lock** (biometric or device PIN) after 60 seconds in the background. A privacy shield blurs the app in the app switcher.
- **Android:** `FLAG_SECURE` blocks screenshots and screen recording in release builds, backups are off, and cleartext HTTP is allowed **only** for local dev hosts (`network_security_config.xml`).
- **iOS:** only local networking may use HTTP (ATS). Face ID requires a usage string.
- **Errors:** 5xx errors never show server internals. Login never reveals whether the email or the password was wrong.
- **Release builds:** `flutter build apk --release --obfuscate --split-debug-info=build/symbols`
