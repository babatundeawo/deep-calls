# Contact form and comments

## Contact form

Messages are saved to the admin inbox (`moderate.html`) and also emailed to the address in `site.config.json` by [FormSubmit](https://formsubmit.co). Reply opens your own mail app.

**Activate it once:** after the site is published, send a test message from the contact page. FormSubmit emails you a confirmation link (check spam). Click it. Until then the page tells readers the message could not be sent and offers their mail app instead.

## Comments (Firebase)

Each essay shows a comment section once the two values below are filled in. Readers need no account. Nothing appears until you approve it.

1. Go to <https://console.firebase.google.com>, **Add project** (Google Analytics is not needed). The free Spark plan is enough to start.
2. **Build → Firestore Database → Create database.** Keep the database ID `(default)` and choose **production mode**.
3. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](../firestore.rules), and **Publish**.
4. **Project settings → General → Your apps**, add a **Web app**. Copy `projectId` and `apiKey`.
5. Put them in `site.config.json` under `comments` (`firebase_project_id`, `firebase_api_key`) and commit.

The web API key is meant to be public; the rules are what protect the data. Do not commit service account files.

### Approving comments

Moderate comments and read contact messages at `moderate.html` on the live site (for example <https://babatundeawo.github.io/deep-calls/moderate.html>). Bookmark it; your account page also links to it and shows what is waiting. Comments send no email, so check it from time to time.

**One-time setup**

1. Firebase console, **Authentication → Get started → Sign-in method**, enable **Email/Password**.
2. **Authentication → Users → Add user**: your email and a strong password.
3. Copy that user's **User UID**.
4. **Firestore Database → Rules**: paste [`firestore.rules`](../firestore.rules), replace `PASTE_YOUR_USER_UID` with the UID, and **Publish**.

Sign in, then use **Approve**, **Hide** or **Delete**. Sign in on `account.html` with that user; you stay signed in on that device until you sign out.

## Reader accounts

Readers can create a free account on `account.html` to keep reading progress, saved essays and private notes. Your own account is the admin: it is the User UID named in `firestore.rules`.

**After any change to `firestore.rules`**, paste the whole file into **Firestore Database → Rules** and **Publish**. Also check that **Authentication → Settings → User actions** allows sign-up.

Firebase sends the password reset emails; the wording is under **Authentication → Templates**.
