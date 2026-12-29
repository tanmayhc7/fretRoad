# fretRoad on iPhone and iPad

`ios/` is a small Swift app that shows the game in a web view. It copies `index.html`, `css/`, `js/`,
`fonts/` and `assets/` from the repo root into the app at build time, so there is **one codebase** and
still no web build step. A change to the web files reaches iOS the next time you build.

Needs: a Mac with Xcode 26 or later. Runs on iOS and iPadOS 16.4 or later.

## Run it on your own device

1. Open `ios/FretRoad.xcodeproj`.
2. Select the **FretRoad** target > **Signing & Capabilities** and choose your **Team**.
3. If Xcode says the bundle identifier is taken, change `io.github.tanmayhc7.fretroad`.
   Pick the final one before the first upload.
4. Choose your iPhone as the run destination and press Run.

## Version and build number

Open **Settings** in the app: the version and build are under the title, for example "Version 0.2.0, build 2".
The website shows the same line. If the website's build is higher, the app on your device is older.

Run `python3 tools/version.py bump` once in every pull request that changes the game or the app. It raises
the build in Settings, in the `?v=` stamps in `index.html` and in the Xcode project. To change the version
name as well, use `bump 0.3.0`. A check on the pull request fails if the build was not raised. If another
pull request was merged first with the same build number, update your branch and bump again.

## TestFlight

1. Join the Apple Developer Program (paid, yearly).
2. In App Store Connect, create the app record with the same bundle identifier.
3. In Xcode choose **Any iOS Device**, then **Product > Archive**, then **Distribute App**.
4. **Internal testers** (up to 100) must be App Store Connect users on your team.
   **External testers** (friends, up to 10,000, by email or public link) need Beta App Review.

Every upload needs a new build number. See above.

## App Store

1. Finish [Turn on Sign in with Apple](ACCOUNTS.md#turn-on-sign-in-with-apple) and try it on an iPhone, deleting the account too.
2. Upload a build as in TestFlight above, then choose it on the version page in App Store Connect.
3. Fill in the listing, privacy answers, age rating and review notes, then **Add for Review**.

What the app does for review, in `js/ios-app.js` unless said otherwise:

- **Film characters (5.2.1).** The guides are called Dev and Noor in the iPhone app, with no mention of *Rockstar*. The website keeps the tribute.
- **AI models (5.1.2).** The app asks before anything is sent to a model, and names the address. A new address asks again.
- **Beta (2.2).** No "beta" labels.
- **No downloaded code (2.5.2).** The PDF and photo readers are in the app (`js/vendor/`), not loaded from the network.
- **Login (4.8, 5.1.1).** Sign in with Apple sits beside Google, and Settings > Account deletes the account.
- **Privacy.** `ios/FretRoad/PrivacyInfo.xcprivacy` lists what an account stores. Keep it, `privacy.html` and the App Store answers the same.

Still worth knowing:

- **Minimum functionality (4.2).** Review can reject apps that look like a repackaged website. Offline
  play and the mic drills are the points to describe in the review notes.
- **Licence.** fretRoad is AGPL-3.0 and App Store terms can conflict with GPL-family licences. As the
  copyright holder you can distribute it yourself; consider adding an explicit App Store exception to
  the licence, especially before accepting outside contributions.

## What differs from the web version

| Feature | In the app |
| --- | --- |
| Opening | A short intro plays while the game loads: stars come out, the road winds up through the pick and the pin drops in. It is a plain fade with Reduce Motion on. The intro is `ios/FretRoad/OpeningAnimation.swift`. |
| Progress | Saved in the app. Move it from Safari with an account, or with Save / Load progress to file. |
| Signing in | Apple's own sheet, or Google's page in the system sign-in window (`ios/FretRoad/SignIn.swift`), because Google blocks it inside a web view. Works in the simulator. |
| Save progress, calendar event | Opens the share sheet. |
| Source and feedback links | Open in Safari. |
| Chromecast | Not available; the TV setting is hidden. |
| Daily reminder | A real iPhone notification, also while the app is closed (`ios/FretRoad/Reminder.swift`). It skips days already practised, opens the daily practice when tapped, and is planned 60 days ahead each time the app is opened. It belongs to the device and does not sync. |
| PDF and photo import | Works offline: the readers are in the app (`js/vendor/`). |

## Device checklist

- [ ] Opening intro plays, hands over smoothly to the game, and fades simply with Reduce Motion on
- [ ] Header clears the Dynamic Island; portrait, landscape and iPad
- [ ] Sound plays with the silent switch on
- [ ] Mic: permission asked once, tuner, string-by-string chords, Strum in Time
- [ ] Sound stays at a normal volume after the mic turns off
- [ ] Progress survives force-quitting the app
- [ ] Add, rename and switch players
- [ ] Save progress to file, then load it back
- [ ] Daily reminder: asks once, arrives with the app closed, opens the daily practice; after saying no, Settings explains it and links to iPhone settings
- [ ] Calendar event from the share sheet
- [ ] Import an mp3, a PDF and a camera photo
- [ ] Footer links open Safari
- [ ] Settings > Account: sign in with Google and with Apple, cancel half way, sync with the website, sign out, delete the account
