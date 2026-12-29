# fretRoad on Android

The app holds the whole game, so it opens and plays without a connection. It needs Android 8 or later.

## Install it

1. On your phone, download [fretRoad.apk](https://github.com/tanmayhc7/FretRoad/releases/latest/download/fretRoad.apk).
2. Open the file. The first time, Android asks you to allow your browser to install apps. Allow it, go back and tap **Install**.
3. The first drill that listens to your guitar asks for the microphone.

**To update,** install the newer APK over the old one. Your progress stays. The app does not update itself:
compare the version in **Settings** with the [newest release](https://github.com/tanmayhc7/FretRoad/releases/latest).

**Bring your progress along.** The app and the website keep separate saves. In the browser, use **Download
progress** at the bottom of the map, then **Import progress** in the app. Uninstalling the app erases its save.

### If Android refuses to install it

Google is making Android check that an app's developer is registered with them, whatever site the app came from.
This began on 30 September 2026 in a few countries, including Indonesia, Singapore and Thailand, and Google plans to
extend it worldwide in 2027. fretRoad is not registered yet. Where the check applies, an unregistered app needs
Android's "advanced flow", which includes a one-day wait, or a computer with `adb install fretRoad.apk`.
See [Google's page](https://support.google.com/android-developer-console/answer/16561738).

## How it is built

`android/` is a small Kotlin app with no libraries that shows the game in a web view. The build copies `index.html`,
`css/`, `js/`, `fonts/` and `assets/` from the repo root into the app, so there is **one codebase**, as on
[iPhone and iPad](IOS.md). The version and build number come from `js/core.js`, which `tools/version.py` raises.

```bash
cd android
./gradlew assembleDebug     # app/build/outputs/apk/debug/app-debug.apk
```

Needs JDK 17 or later and the Android SDK, or open `android/` in Android Studio. To test a debug build on a connected
phone or emulator, run `python3 tests/android_app.py android/app/build/outputs/apk/debug/app-debug.apk`. It
reinstalls the app, so it erases that app's progress.

## Releases

`.github/workflows/android.yml` tests every pull request on an emulator. When a new build number reaches `main`, it
signs the APK and publishes it on the [Releases page](https://github.com/tanmayhc7/FretRoad/releases).

Publishing needs two repository secrets (**Settings > Secrets and variables > Actions**). Without them it is skipped.

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The release key file, as base64 text |
| `ANDROID_KEYSTORE_PASSWORD` | Its password |

**Keep a copy of the key and its password somewhere safe, and never commit them.** Android only accepts an update signed
with the same key. If the key is lost, everyone has to uninstall, which erases their progress, and start again.
`android/release-key.sha256` is the key's public fingerprint. The workflow refuses to publish an APK signed with another key.

## What differs from the web version

| Feature | In the app |
| --- | --- |
| Progress | Saved in the app and left out of Google's phone backup, because it can hold your AI key. |
| Download progress, calendar event | Android asks where to save the file. The calendar event then opens in your calendar app. |
| Account and sync | Not available yet, because Google blocks its sign-in inside a web view. Move progress with a file. |
| Back button | Closes an open panel, goes back a page, and leaves the app from the map. |
| Screen | Stays on for ten minutes after your last touch, since both hands are on the guitar. |
| Source and feedback links | Open in your browser. |
| Chromecast, voice input, reading aloud, reminder notifications | Not available in a web view. Use the calendar event for reminders. |
| PDF and photo import | Works offline: the readers are in the app (`js/vendor/`). |
| AI model on the phone itself | Works over `http://localhost`. Any other address must be https. |

## Device checklist

- [ ] Header clears the status bar and camera cutout, upright and sideways
- [ ] The keyboard does not cover the box you type in
- [ ] Mic: permission asked once, tuner, string-by-string chords, Strum in Time
- [ ] Progress survives swiping the app away
- [ ] Download progress, then import it
- [ ] Add the calendar event
- [ ] Import an mp3, a PDF and a photo
- [ ] Rename a player
