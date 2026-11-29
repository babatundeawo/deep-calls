# Security

Deep Calls is a static site with optional reader accounts (Firebase Authentication). An account stores the reader's name, email, reading progress, saved essays and private notes; the sign-in session is kept in the reader's browser. Contact messages are delivered by email through FormSubmit and kept in Firestore, readable only by the owner. Essay comments, when switched on, store the reader's chosen name and comment in Google Cloud Firestore; access is limited by `firestore.rules`.

If you find a security problem, please email babatundeawoyemi91@gmail.com or use GitHub's private "Report a vulnerability" option on the Security tab. Please do not post details publicly until it is fixed.
