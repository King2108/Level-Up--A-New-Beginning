# LEVEL UP — Android APK Build Guide (Capacitor 8)

Your existing LEVEL UP Vite/React/Firebase application has been wrapped with **Capacitor 8** without redesigning or removing any features.

> **Important honesty note:** Because Java (JDK) and the Android SDK are not installed in the cloud build container where this project was configured, **no APK file has been compiled yet**. Everything inside `android/` is ready for you to build the APK locally in Android Studio or via Gradle.

---

## 1. What Has Been Configured

- **App Name:** `LEVEL UP` (`android/app/src/main/res/values/strings.xml`)
- **Application ID / Package Name:** `app.levelup.ecosystem` (`capacitor.config.ts`, `android/app/build.gradle`)
- **Capacitor Version:** v8.x (compatible with Node.js 22+ LTS)
- **Installed Capacitor Plugins:**
  - `@capacitor/app` — Hardware back-button handling (closes modals/workspaces/tabs cleanly before minimizing).
  - `@capacitor/splash-screen` — Dark launch splash screen (`#090A0F`) with smooth fade-out.
  - `@capacitor/status-bar` — Dark status bar matching LEVEL UP's midnight theme (`#090A0F`).
- **Custom Native Android Plugins (registered in `MainActivity.java`):**
  - `LevelUpUpdaterPlugin` — WorkManager in-app APK downloader, SHA-256 & signing-certificate verifier, midnight schedule, and boot receiver.
  - `LevelUpLocalAiPlugin` — MediaPipe Tasks GenAI runtime for on-device Qwen2.5 1.5B / 0.5B inference and resumable model downloads.
  - `LevelUpPermissionsPlugin` — Runtime permission inspection and Android Settings deep links.
  - `LevelUpLocationPlugin` — Dedicated foreground GPS service (`LocationForegroundService`) for Running Workspace.
  - `LevelUpMediaPlugin` — Scoped MediaStore export into `Pictures/LEVEL UP`.
  - `LevelUpUsageStatsPlugin` — Optional UsageStats Digital Wellbeing background monitor.
  - `LevelUpAlarmPlugin` — Direct-boot exact Wake-Up Missions alarm scheduler and `mediaPlayback` foreground service.
  - `LevelUpBackgroundPlugin` — Task alarms, smart reminders, Discipline monitor, AI job polling, cloud sync worker, gym rest timer, widget snapshot, and Quick Settings tile integration.
- **Additional Native Components:**
  - `PauseOverlayAccessibilityService` & `PauseOverlayActivity` (strictly opt-in Discipline pause screen).
  - `LevelUpWidgetProvider` (home-screen widget) & `LevelUpQuickTileService` (Quick Settings tile).
- **Launcher Icons & Splash Screens:** Generated across all Android density buckets (`mdpi`–`xxxhdpi`, standard, round, adaptive foreground, and portrait/landscape splash screens) from `public/pwa-512x512.png` and `public/pwa-maskable-512x512.png`.
- **Android WebView Compatibility & Security:**
  - `server.androidScheme: 'https'` enabled so Web Crypto, IndexedDB, Geolocation, WebAuthn, and Firebase work on a secure origin (`https://localhost`).
  - `registerSW()` (Vite PWA service worker) is automatically skipped inside the native Android WebView to prevent asset-caching conflicts; it remains enabled on web/PWA.
  - `MainActivity.java` enables DOM storage, database storage, geolocation, and sets the native window/WebView background to `#090A0F` (no white flash). `FLAG_SECURE` is toggled dynamically via `LevelUpMedia.setSecureScreen` only while private vault screens are open.
  - `android:allowBackup="false"` and `android:fullBackupContent="false"` prevent silent Android Auto Backup extraction of private local data; Firebase Cloud Sync, Recovery Snapshots, and JSON Backup/Import remain active.
  - `android:windowSoftInputMode="adjustResize"` ensures the soft keyboard does not cover input fields.
  - `android:usesCleartextTraffic="false"` enforces HTTPS.
  - MediaPipe Pose WASM binaries (`vision_wasm_internal.wasm`, `vision_wasm_module_internal.wasm`) live in `public/mediapipe/wasm/` for Wake-Up Missions, Calisthenics Rep Tracker, and Posture Scans.
  - All `/api/ai/*` calls route through `src/lib/api.ts` (`apiUrl(...)`) so they keep using relative URLs on the web and support `VITE_API_BASE_URL` for native APK builds.

---

## 2. Android Permissions Explained

Configured in `android/app/src/main/AndroidManifest.xml`:

| Permission | Why It Is Required |
|---|---|
| `android.permission.INTERNET` | Firebase Auth/Firestore cloud sync, optional hosted AI backend calls, and opt-in model/APK downloads. |
| `android.permission.ACCESS_NETWORK_STATE` | Lets the app and Firebase accurately detect offline vs. online status for local-first sync and Wi-Fi-only downloads. |
| `android.permission.ACCESS_COARSE_LOCATION` | Approximate location fallback for the Running Workspace GPS tracker. |
| `android.permission.ACCESS_FINE_LOCATION` | Real-time GPS route, distance, and pace tracking in Running Workspace. |
| `android.permission.POST_NOTIFICATIONS` | Android 13+ runtime permission for alarm reminders, downloads, and achievement notifications. |
| `android.permission.VIBRATE` | Vibration feedback for active alarms. |
| `android.permission.USE_BIOMETRIC` | Device fingerprint / biometric unlock prompt support for Secret Chamber. |
| `android.permission.CAMERA` | Live pose verification for Wake-Up Missions, Calisthenics Rep Tracker, and Body/Posture/Outfit Scans. |
| `android.permission.SCHEDULE_EXACT_ALARM` / `USE_FULL_SCREEN_INTENT` / `WAKE_LOCK` | Reliable Wake-Up Mission alarms over the lock screen. |
| `android.permission.REQUEST_INSTALL_PACKAGES` / `RECEIVE_BOOT_COMPLETED` | Native in-app APK updater and alarm/worker rescheduling after reboot. |
| `android.permission.FOREGROUND_SERVICE_*` | Data sync (model downloads), location (GPS runs), and mediaPlayback (alarms). |
| `android.permission.PACKAGE_USAGE_STATS` | Optional Digital Wellbeing screen-time insights (granted manually in Android Settings). |
| `android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Optional prompt for reliable closed-app alarms and monitoring on HyperOS/MIUI. |
| `android.permission.WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="28"`) | Legacy fallback only for Android 9 and older; Android 10+ uses scoped MediaStore. |

- Hardware features `location.gps`, `fingerprint`, `camera`, and `camera.front` are marked `android:required="false"` so the APK installs cleanly across devices/emulators.

---

## 3. Prerequisites on Your Computer

1. **Node.js 22+ LTS** (already compatible with this project's Capacitor 8 setup).
2. **Android Studio** (latest stable, includes JDK 21 and Android SDK Manager).
3. Inside **Android Studio → Settings → Languages & Frameworks → Android SDK**, install:
   - **Android SDK Platform 36** (`compileSdkVersion = 36`, `targetSdkVersion = 36`)
   - **Android SDK Build-Tools 36.0.0**
   - **Android SDK Command-line Tools (latest)**

---

## 4. Before Building: Three Important Native Notes

### A. Optional Online AI Backend (`VITE_API_BASE_URL`)
A Capacitor APK runs your compiled `dist/` frontend inside an Android WebView — it does **not** run the Node.js `server.ts` Express backend on the phone.
- Offline classification, offline progress parsing, local storage, IndexedDB, Firebase Auth/Firestore cloud sync, GPS running, gym logs, Activity Card Studio, and Secret Chamber all work natively without `server.ts`.
- To enable **online Gemini AI** features inside the APK, deploy `server.ts` to an HTTPS host (e.g., Cloud Run) with `GEMINI_API_KEY` set **on the server**, then create `.env.production` (or set the `VITE_API_BASE_URL` GitHub Actions variable) before building:
  ```env
  VITE_API_BASE_URL=https://your-deployed-levelup-backend.example.com
  ```
  Then rebuild and sync (`npm run cap:sync`). Never put `GEMINI_API_KEY` inside the APK or `VITE_*` variables.

### B. Google Sign-In Inside Android WebView
Web `signInWithPopup` can be blocked by Google's embedded WebView OAuth policy (`disallowed_useragent`).
- Your existing Firebase Auth & Firestore configuration (`firebase-applet-config.json`) is preserved intact for web and browser use.
- If you want native one-tap Google Sign-In directly inside the standalone APK:
  1. Register your Android app (`app.levelup.ecosystem`) and its debug/release **SHA-1 & SHA-256** fingerprints in the Firebase Console.
  2. Download `google-services.json` into `android/app/google-services.json` (`android/app/build.gradle` auto-detects it, and `.gitignore` keeps it out of Git).
  3. Install and wire `@capacitor-firebase/authentication` (or use Chrome Custom Tabs) to exchange the native Google ID token with Firebase Auth.

### C. Screenshot Blocking (`FLAG_SECURE`) & CI Privacy Gate
- `FLAG_SECURE` is applied **dynamically only while private screens are open** (`SecretChamber` and `PrivateUrgeControl` via `acquireSecureScreen()` -> `LevelUpMedia.setSecureScreen`). Normal screens (Home, Tasks, Plan, Stats, Settings, AI) allow regular screenshots.
- `.github/workflows/build-android-apk.yml` enforces a **Privacy & repository hygiene gate** before building and after `cap sync android`, failing fast if `aistudio/` folders, `.data/`, `*.jks`/`*.keystore`, or non-example `.env` files appear.

---

## 5. Build & Sync Web Assets

From the project root:

```bash
npm install
npm run cap:sync
```

(`npm run cap:sync` runs `npm run build` followed by `npx cap sync android`.)

---

## 6. Generating a Signed Release APK

### Option A — Android Studio (Recommended / Easiest)
1. Open the Android project:
   ```bash
   npm run cap:open
   ```
   *(Or open the `android/` folder directly in Android Studio and wait for Gradle sync to finish.)*
2. Click **Build → Generate Signed App Bundle / APK…**.
3. Choose **APK** and click **Next**.
4. Under **Key store path**:
   - First time: click **Create new…**, choose a safe path outside the repo (e.g., `~/keys/levelup-release.jks`), set strong passwords, key alias (e.g., `levelup`), and validity (`25` years). **Back up this keystore safely** — you need the exact same keystore for future updates.
   - Subsequent updates: pick your existing keystore file and enter the passwords/alias.
5. Select **release** build variant and click **Create**.
6. Your signed APK will be output at:
   ```
   android/app/release/app-release.apk
   ```

### Option B — Command Line (Gradle)
1. Generate a release keystore once (requires JDK `keytool`):
   ```bash
   keytool -genkey -v -keystore levelup-release.jks \
     -keyalg RSA -keysize 2048 -validity 10000 -alias levelup
   ```
2. Build an **unsigned** release APK first (or configure signing in Android Studio / `keystore.properties`):
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
   Output: `android/app/build/outputs/apk/release/app-release-unsigned.apk`
3. Sign it with `apksigner` (from Android SDK `build-tools`):
   ```bash
   apksigner sign --ks /path/to/levelup-release.jks \
     --out app-release-signed.apk \
     app/build/outputs/apk/release/app-release-unsigned.apk
   ```
4. Verify signature:
   ```bash
   apksigner verify --verbose app-release-signed.apk
   ```

*(For quick testing on your phone via USB cable, you can also run `./gradlew assembleDebug` to get `android/app/build/outputs/apk/debug/app-debug.apk`.)*

---

## 7. Installing on Your POCO F7 (HyperOS 3)

1. Copy `app-release.apk` (or `app-debug.apk`) to your phone or install over USB:
   ```bash
   adb install -r android/app/release/app-release.apk
   ```
2. If sideloading from the phone file manager, allow **Install unknown apps** for your file manager in HyperOS Settings.
3. On first launch, grant **Location** (when using Running GPS) and **Notifications** (when using Alarms).
