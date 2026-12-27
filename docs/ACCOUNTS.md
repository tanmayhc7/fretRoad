# Accounts and sync

A player can link a Google account under **Settings > Account**, and their progress then follows them between the website and the
iPhone app. It is optional: without one, none of your progress is sent anywhere. Accounts are **off** until `js/cloud/cloud-config.js` names a
Firebase project. The free Spark plan is enough and needs no card.

## What it does

- One account belongs to one player. Other players on the device are untouched and can link their own.
- The whole save is stored as one document, `saves/<user id>` in Firestore: stops, scores, practice, songs, settings and the
  coach's notes and chat. Model keys, player names and song recordings stay on the device.
- Changes upload within about 30 seconds and when the page is hidden. Other devices pick them up when opened or brought back.
- If two devices changed while apart, the two saves are combined: every stop and song is kept and the better score wins.
- **Delete account** removes the stored copy and the account. Progress on the device stays.

## Set up Firebase

1. In the [Firebase console](https://console.firebase.google.com/) create a project.
2. **Authentication > Sign-in method**: turn on **Google**. **Settings > Authorized domains**: add `tanmayhc7.github.io`.
3. **Firestore Database**: create one in production mode, then paste `firebase/firestore.rules` into its **Rules** tab and publish.
   Without this step every sync is refused.
4. **Project settings > Your apps**: add a **Web** app. Copy `apiKey`, `authDomain`, `projectId` and `appId` to `cloud-config.js`.
5. Add an **Apple** app with bundle ID `io.github.tanmayhc7.fretroad`, after step 2. Copy `CLIENT_ID` from its
   `GoogleService-Info.plist` to `iosClientId`. The file itself is not needed in the app. Until it is filled in, the iPhone app
   hides Account.

These values are not secrets. The rules are what keep each save private.

## Turn on Sign in with Apple

Needs the paid Apple Developer Program, for the website too. The code is in place but has not been run against Apple yet.

1. In Apple's developer site, turn on **Sign in with Apple** for the app's identifier, then create a **Services ID** for the website
   with the return URL `https://<project>.firebaseapp.com/__/auth/handler`, and a **Sign in with Apple key**.
   Also add the website itself, as in `appleWeb` in `cloud-config.js`: domain `tanmayhc7.github.io`, return URL
   `https://tanmayhc7.github.io/fretRoad/`. Without it Apple refuses sign-in on the website.
2. In Firebase, **Authentication > Sign-in method > Apple**: enter the Services ID, team ID, key ID and key.
3. The Xcode project already asks for the capability (`ios/FretRoad.entitlements`), and `apple:true` in `cloud-config.js` shows the button.
4. Test signing in and deleting an account on the website and on an iPhone.

Turn it on before the app goes to the App Store: Apple expects a private option such as its own beside Google sign-in.

## Test

`cd firebase && npx firebase-tools emulators:start --project demo-fretroad` (needs Java), then `python3 tests/ui_cloud.py`.
