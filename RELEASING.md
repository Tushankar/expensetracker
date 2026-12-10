# Releasing Paisa

How to build Paisa for Android and iOS, and how people install it. Every build runs on
EAS Build (Expo's cloud), so iOS builds work from Windows too.

| | |
|---|---|
| Expo project | `@tushankar_app/expensetracker` (id `d5a30573-3fc3-437c-bca7-b4caeec68bb2`) |
| App name | Paisa |
| Android package / iOS bundle id | `online.tushankar.paisa`. **Never change it after users install the app**: a different id is a different app, and existing installs cannot update to it. |
| API used by every build profile | `https://expense.tushankar.online/api/v1` (set in `eas.json` → `env`) |
| Version numbers | Remote (`cli.appVersionSource: "remote"`). EAS raises Android `versionCode` and iOS `buildNumber` on every build. You raise `version` in `app.json` yourself for a user-visible release (1.0.0 → 1.0.1). |

## Build profiles (`eas.json`)

| Profile | Android output | iOS output | Needs a paid Apple account? |
|---|---|---|---|
| `apk` | Release-signed `.apk` to install directly | Ad hoc `.ipa`, registered devices only | Yes, for iOS |
| `production` | `.aab` for Google Play | App Store / TestFlight `.ipa` | Yes, for iOS |
| `ios-simulator` | n/a | Simulator `.app` (runs only in the Xcode Simulator on a Mac) | No |

The `apk` and `production` builds are signed with the same Android keystore. EAS
created it and stores it under the project's credentials. **Download a backup now**:
run `eas credentials -p android`, choose "Keystore: Manage everything needed to build
your project" → "Download existing keystore", and keep the file and passwords
somewhere safe. Without that key you cannot ship an update to anyone who installed
the APK.

There is no `development` profile, because the app does not use `expo-dev-client`.
For day-to-day work, `npm start` with Expo Go is still enough.

## Before every release

```bash
npm run typecheck
npm run lint
npm run verify
npx expo-doctor@latest
curl https://expense.tushankar.online/api/v1/health   # expect "database":"connected"
```

## Commands

Log in once on a new machine: `npm install -g eas-cli`, then `eas login`.

```bash
# Android APK for direct download
eas build --platform android --profile apk

# Android App Bundle for Google Play
eas build --platform android --profile production

# Both Android builds (run one after the other)
eas build --platform android --profile apk && eas build --platform android --profile production

# iOS for TestFlight / App Store (needs Apple Developer Program, see below)
eas build --platform ios --profile production
eas submit --platform ios --latest          # uploads the build to App Store Connect / TestFlight

# iOS simulator build (no Apple account), proves the iOS app compiles
eas build --platform ios --profile ios-simulator

# Later, Google Play upload (needs a Play Console account and a service-account key)
eas submit --platform android --latest

# Check builds / download artifacts
eas build:list
eas build:view <build-id>
```

Add `--no-wait` to queue a build and get its link without waiting. The free EAS plan
runs one build at a time and limits how many builds you get each month.

## Installing on Android (APK)

1. Open the build page on expo.dev (`eas build:list` prints the link), or share the
   `.apk` download link or the file itself.
2. On the phone, open the link in Chrome and download the `.apk`.
3. Tap the downloaded file. Android asks to allow installs from this source (Chrome or
   Files). Turn on **Allow from this source**, then go back.
4. Tap **Install**. If Play Protect warns that the app is unrecognised, choose
   **More details → Install anyway**. This happens with any app installed outside
   Google Play.
5. Paisa appears on the home screen and in the app drawer. It does not need Expo Go.

**Updates:** build a new APK with the `apk` profile and send it out. Installing it over
the old one keeps the user's sign-in, because the package id and signing key are the same.

**Moving to Google Play later:** upload the `.aab` from the `production` profile. On the
Play Console's app-signing step, choose to use your own key (upload the keystore you
downloaded above). Then people who installed the APK can update from Play. If Google
generates a new key instead, APK users have to uninstall and reinstall once.

## iOS: what works with which Apple account

**Free Apple ID (what you have now)**

- EAS Build cannot sign an iPhone build with a free Apple ID. Every device build
  (`apk`/`production` on iOS) needs a distribution certificate and provisioning
  profile, and only the paid Apple Developer Program issues those.
- With a free Apple ID you *can* put the app on **your own** iPhone, through Xcode on a
  Mac (or a sideloading tool such as Sideloadly or AltStore on Windows, which needs an
  `.ipa` built for real devices, and EAS cannot produce one without credentials). Apple's
  limits on free provisioning: the app **stops opening after 7 days** until you re-sign
  it, at most **3 sideloaded apps** per device, and it is tied to your Apple ID.
  It is fine for testing on your own phone. It is not a way to give the app to other people.
- No TestFlight, no ad hoc distribution, no App Store with a free Apple ID.
- `eas build -p ios --profile ios-simulator` works without any Apple account. It proves
  the iOS build compiles, but the result runs only in the iOS Simulator on a Mac.

**Paid Apple Developer Program (US$99/year, developer.apple.com/programs)**

| Route | Who can install | Command |
|---|---|---|
| TestFlight, internal testers | Up to 100 people on your App Store Connect team, no review | `eas build -p ios --profile production` then `eas submit -p ios --latest` |
| TestFlight, external testers | Up to 10,000 people by email or public link, after a light Beta App Review | same, then add a group in App Store Connect |
| Ad hoc | Up to 100 registered iPhones per year. Register each with `eas device:create` before building | `eas build -p ios --profile apk` |
| App Store | Everyone | `production` build → `eas submit` → App Review |

The first time you run an iOS device build, run it **interactively** (without
`--non-interactive`). EAS asks you to sign in with the paid Apple ID and then creates
the certificate, provisioning profile and App Store Connect app record for you.

### Still to do on the Apple side (all need the paid membership)

1. Enroll in the Apple Developer Program (individual is enough). Approval can take
   1–2 days.
2. Run `eas build -p ios --profile production` interactively and sign in when asked.
   EAS registers the bundle id `online.tushankar.paisa` and creates the certificates.
3. Run `eas submit -p ios --latest`. It creates the app in App Store Connect if
   needed and uploads the build. Processing takes about 10–30 minutes.
4. In App Store Connect → TestFlight, add testers. External testers also need
   "Test Information" (contact email, beta description) and a Beta App Review.
5. Before an App Store release, also provide: a privacy policy URL (the app stores
   accounts and financial data on your server), App Privacy answers, screenshots
   (6.9" iPhone, plus 13" iPad because `supportsTablet` is `true`, or set it to `false`),
   an age rating, and a demo account for App Review. Apple's rule that apps with
   sign-up must offer in-app account deletion is already met: Settings → Close account.

Export compliance is already handled: `ios.config.usesNonExemptEncryption: false` in
`app.json` (the app only uses HTTPS), so App Store Connect will not ask about it for
each build.
