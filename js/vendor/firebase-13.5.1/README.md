Firebase JavaScript SDK 13.5.1 (`firebase-app.js` and `firebase-auth.js` from the npm package `firebase`), Copyright Google LLC,
[Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). Two changes: the import in `firebase-auth.js` points at the copy
beside it instead of www.gstatic.com, and the source map lines are gone. Loaded only when a player opens Settings or is signed in.
To update: `npm pack firebase`, make the same two changes in a new `firebase-<version>` folder, and change `CLD.sdk` in `js/cloud/cloud.js`.
