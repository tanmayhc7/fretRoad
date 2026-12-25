/* Which Firebase project holds the accounts. These values are public by design (every Firebase web page ships them); what protects
   the data is firebase/firestore.rules. While projectId is empty, accounts are off and nothing about them is shown.
   Setup steps: docs/ACCOUNTS.md */
var CLOUD_CONFIG={
  apiKey:'',
  authDomain:'',
  projectId:'',
  appId:'',
  iosClientId:'',      /* CLIENT_ID in GoogleService-Info.plist: Google sign-in in the iPhone app */
  apple:false          /* Sign in with Apple needs a paid Apple Developer membership. Turn on after the steps in docs/ACCOUNTS.md */
};
