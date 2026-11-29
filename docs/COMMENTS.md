# Contact form and comments

## Contact form

Messages are emailed to the address in `site.config.json` by [FormSubmit](https://formsubmit.co).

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

You get an email for each new comment (after FormSubmit is activated). In the Firebase console open **Firestore Database → comments**, pick the document, and change `approved` from `false` to `true`. Delete the document to reject it.
