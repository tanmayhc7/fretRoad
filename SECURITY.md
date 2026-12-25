# Security

fretRoad runs entirely in your browser. Progress stays in your browser's local storage. There is one optional exception: a player who signs in has their progress stored in Firebase, readable only by their own account (`firebase/firestore.rules`, [what is stored](privacy.html)). The microphone is only used to listen live and never records.

If you find a security problem, please report it privately through the repository's **Security** tab → **Report a vulnerability** rather than a public issue. For anything that is not sensitive, a normal issue is fine.
