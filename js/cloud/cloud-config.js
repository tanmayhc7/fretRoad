/* Which Firebase project holds the accounts. These values are public by design (every Firebase web page ships them); what protects
   the data is firebase/firestore.rules. While projectId is empty, accounts are off and nothing about them is shown.
   Setup steps: docs/ACCOUNTS.md */
var CLOUD_CONFIG={
  apiKey:'AIzaSyChNzF6fLHLzt_-Q-5cafV97DIvpHSBbo8',
  authDomain:'fretroad.firebaseapp.com',
  projectId:'fretroad',
  appId:'1:374980067656:web:4ef3a9c2921a1e1c0cb37d',
  iosClientId:'374980067656-lhkr99c9sala7m3ibgkfn5v75d42ef14.apps.googleusercontent.com',      /* CLIENT_ID in GoogleService-Info.plist: Google sign-in in the iPhone app */
  /* the website's own Sign in with Apple window (see cloudAppleReady). The address must be a Return URL of this Services ID */
  appleWeb:{clientId:'io.github.tanmayhc7.fretroad.web',redirectURI:'https://tanmayhc7.github.io/fretRoad/'},
  apple:true           /* Sign in with Apple needs the steps in docs/ACCOUNTS.md. The App Store expects it beside Google */
};
