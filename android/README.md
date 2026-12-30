# Bonjaar for Android

The same app as the one for iPhone, in Kotlin with Jetpack Compose. People log in on ah.nl inside the app. The app then reads all their receipts in that page, saves them on the phone and shows a story for every year.

## Run it

1. Install Android Studio, and let it install the Android SDK. An older version of Android Studio may not open the project, so update it first.
2. Open this folder in Android Studio and press Run.

Without Android Studio's window:

```bash
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
./gradlew :app:installDebug
```

Every build runs `scripts/build-android.mjs`, so changes in `lib/wrapped/`, `components/groceries.tsx` and `extension/collect.js` come along by themselves. That needs Node 24.

## Shared with the website and the iPhone app

- `extension/collect.js` reads the receipts. The app bundles it unchanged.
- `lib/wrapped/` does all calculations. The app runs that code in Android's JavaScript sandbox, which is part of Android System WebView.
- The screens are written again for every app: `ios/Bonjaar/Slides.swift` and `Slides.kt`, and so on. Change both.
- Headlines use Roboto Flex, because Android doesn't have the narrow letters of the iPhone. Its licence is in `app/src/main/assets/licenses`.

## Privacy

The AH login is removed when the login screen closes, and again before the next login. Receipts are saved in one encrypted file on the phone, outside of backups, until the person chooses "Wis alle bonnen" or deletes the app. The receipts are never sent anywhere.

## Test it

With a phone or an emulator connected:

```bash
./gradlew :app:connectedDebugAndroidTest
```

This removes the app and its receipts from that phone afterwards. To fill the app with made-up receipts, put a JSON list of receipts (see `SavedReceipt`) on the phone, install both the app and its tests, and run:

```bash
adb shell am instrument -w -e class com.jillevdt.bonjaar.SeedTest -e receipts /data/local/tmp/receipts.json com.jillevdt.bonjaar.test/androidx.test.runner.AndroidJUnitRunner
```

To try the leaderboard, groups and shared prices against a local website, add `-Psite=http://10.0.2.2:3000` to a debug build. That's the address of your computer inside the emulator.

## Release it

1. Raise `versionCode` in `app/build.gradle.kts`. Google Play accepts every number once.
2. Make an upload key once, and keep it and its password somewhere safe:

   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```

3. Write `keystore.properties` in this folder, with `storeFile=upload.jks`, `storePassword`, `keyAlias=upload` and `keyPassword`. Git ignores both files.
4. Run `./gradlew :app:bundleRelease` and upload `app/build/outputs/bundle/release/app-release.aab` to Google Play.
