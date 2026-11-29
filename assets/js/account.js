/* ==========================================================================
   Account page: sign in, create an account, and the reader's dashboard
   ========================================================================== */
(() => {
  "use strict";

  const box = document.querySelector("[data-account]");
  const DC = window.DC;
  if (!box || !DC || !DC.account) return;

  const account = DC.account;
  const titles = JSON.parse(box.querySelector("[data-titles]").textContent);
  const $ = (selector) => box.querySelector(selector);
  const guest = $("[data-guest]");
  const member = $("[data-member]");
  const status = $("[data-status]");
  const form = $("[data-auth-form]");
  let mode = "signin";

  const MESSAGES = {
    EMAIL_EXISTS: "That email already has an account. Sign in instead.",
    INVALID_LOGIN_CREDENTIALS: "Wrong email or password.",
    INVALID_PASSWORD: "Wrong password.",
    EMAIL_NOT_FOUND: "Wrong email or password.",
    INVALID_EMAIL: "That email address does not look right.",
    WEAK_PASSWORD: "Choose a longer password.",
    TOO_MANY_ATTEMPTS_TRY_LATER: "Too many attempts. Please wait a while and try again.",
    OPERATION_NOT_ALLOWED: "Accounts are not switched on yet.",
    ADMIN_ONLY_OPERATION: "New accounts are not open yet.",
  };
  const explain = (error) => MESSAGES[error.code] || "Something went wrong. Check your connection and try again.";

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text; // textContent only: notes are never treated as HTML
    return node;
  };

  const setMode = (next) => {
    mode = next;
    const creating = mode === "signup";
    box.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
    $("[data-name-field]").hidden = !creating;
    form.elements.name.required = creating;
    form.elements.password.autocomplete = creating ? "new-password" : "current-password";
    form.elements.password.minLength = creating ? 8 : 1;
    $("[data-submit]").textContent = creating ? "Create account" : "Sign in";
    $("[data-reset]").hidden = creating;
    status.textContent = "";
  };

  const stat = (value, label) => {
    const item = el("li", "reader-stat");
    item.append(el("strong", "", String(value)), el("span", "", label));
    return item;
  };

  const essayItem = (doc) => {
    const item = el("li", "comment");
    const link = el("a", "dash__title", titles[doc.slug]);
    link.href = `writeups/${encodeURIComponent(doc.slug)}.html`;
    item.append(link);
    const bar = el("progress", "dash__progress");
    bar.max = 100;
    bar.value = doc.progress;
    bar.setAttribute("aria-label", `${titles[doc.slug]}: ${doc.progress}% read`);
    item.append(bar, el("p", "dash__meta", `${doc.progress}% read${doc.saved ? " · Saved" : ""}`));
    if (doc.note) item.append(el("p", "comment__body", doc.note));
    return item;
  };

  const dashboard = async () => {
    const session = account.user();
    guest.hidden = true;
    member.hidden = false;
    const who = session.name ? session.name + " (" + session.email + ")" : session.email;
    $("[data-hello]").textContent = "Signed in as " + who;
    status.textContent = "Loading your reading…";
    try {
      const docs = (await account.listEssays()).filter((d) => titles[d.slug]).sort((a, b) => b.updated.localeCompare(a.updated));
      const total = Object.keys(titles).length;
      $("[data-stats]").replaceChildren(
        stat(`${docs.filter((d) => d.progress >= 90).length} of ${total}`, "essays finished"),
        stat(docs.filter((d) => d.progress > 0 && d.progress < 90).length, "in progress"),
        stat(docs.filter((d) => d.saved).length, "saved"),
        stat(docs.filter((d) => d.note).length, "with notes"),
      );
      const fill = (selector, rows, empty) => {
        $(selector).replaceChildren(...(rows.length ? rows.map(essayItem) : [el("li", "comments__status", empty)]));
      };
      fill("[data-reading]", docs.filter((d) => d.progress > 0 || d.saved), "Open any essay and your progress will appear here.");
      fill("[data-notes]", docs.filter((d) => d.note), "No notes yet. You can write one at the end of any essay.");
      status.textContent = "";

      const pending = await account.pendingComments();
      const admin = pending !== null;
      $("[data-admin]").hidden = !admin;
      $("[data-danger]").hidden = admin; // the owner account is managed in Firebase, so it cannot be deleted by accident
      if (admin) {
        const messages = await account.newMessages();
        const mail = messages === null ? "Publish the latest firestore.rules to see messages." : "New messages: " + messages + ".";
        $("[data-pending]").textContent = "Comments waiting: " + pending + ". " + mail;
      }
    } catch (error) {
      if (error.status === 401) return signedOut("Please sign in again.");
      status.textContent = "Your reading could not be loaded. Check your connection and refresh.";
    }
  };

  const signedOut = (message) => {
    member.hidden = true;
    guest.hidden = false;
    $("[data-admin]").hidden = true;
    setMode("signin");
    status.textContent = message || "";
  };

  box.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("[data-submit]");
    const { name, email, password } = form.elements;
    button.disabled = true;
    status.textContent = "Please wait…";
    try {
      if (mode === "signup") await account.signUp(name.value.trim(), email.value.trim(), password.value);
      else await account.signIn(email.value.trim(), password.value);
      form.reset();
      await dashboard();
    } catch (error) {
      status.textContent = explain(error);
    }
    button.disabled = false;
  });

  $("[data-reset]").addEventListener("click", async () => {
    const email = form.elements.email.value.trim();
    if (!email) { status.textContent = "Type your email first, then choose Forgot password."; return; }
    try {
      await account.reset(email);
      status.textContent = "If that email has an account, a reset link is on its way.";
    } catch (error) {
      status.textContent = explain(error);
    }
  });

  $("[data-signout]").addEventListener("click", () => { account.signOut(); signedOut("Signed out."); });

  $("[data-delete-form]").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!window.confirm("Delete your account, progress and notes for good?")) return;
    const field = event.target.elements.confirm;
    try {
      await account.deleteAccount(field.value);
      field.value = "";
      signedOut("Your account and notes have been deleted.");
    } catch (error) {
      status.textContent = explain(error);
    }
  });

  if (account.user()) dashboard(); else signedOut();
})();
