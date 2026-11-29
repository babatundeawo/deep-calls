/* ==========================================================================
   Comment moderation (owner only)
   Signs in with Firebase Authentication's REST API and manages comments in
   Firestore. firestore.rules decide who may do this; this page only asks.
   The sign-in token is kept in memory and never stored.
   ========================================================================== */
(() => {
  "use strict";

  const box = document.querySelector("[data-moderate]");
  if (!box) return;

  const DC = window.DC || {};
  const { project, key } = box.dataset;
  const root = `projects/${project}/databases/(default)/documents`;
  const api = `https://firestore.googleapis.com/v1/${root}`;
  const titles = JSON.parse(box.querySelector("[data-titles]").textContent);
  const form = box.querySelector("[data-login]");
  const panel = box.querySelector("[data-panel]");
  const list = box.querySelector("[data-list]");
  const status = box.querySelector("[data-status]");
  const views = Array.from(box.querySelectorAll("[data-view]"));
  let token = "";
  let view = "pending";
  let request = 0;

  const post = async (url, body) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
    return response.json();
  };

  const signOut = (message) => {
    token = "";
    request += 1;
    list.replaceChildren();
    panel.hidden = true;
    form.hidden = false;
    status.textContent = message || "";
  };

  const explain = (error, fallback) => {
    if (error.status === 401) return signOut("Your sign-in has expired. Please sign in again.");
    status.textContent = error.status === 403
      ? "Permission denied. Check that firestore.rules are published with your User UID."
      : fallback;
  };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text; // textContent only: never treat reader input as HTML
    return node;
  };

  const act = async (item, write, done) => {
    const buttons = item.querySelectorAll("button");
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await post(`${api}:commit?key=${encodeURIComponent(key)}`, { writes: [write] });
      item.remove();
      if (DC.toast) DC.toast(done);
      if (!list.children.length) status.textContent = "Nothing left here.";
    } catch (error) {
      buttons.forEach((b) => { b.disabled = false; });
      explain(error, "That did not work. Please try again.");
    }
  };

  const setApproved = (name, approved) => ({
    update: { name, fields: { approved: { booleanValue: approved } } },
    updateMask: { fieldPaths: ["approved"] },
    currentDocument: { exists: true },
  });

  const render = (doc) => {
    const text = (field) => (doc.fields[field] && doc.fields[field].stringValue) || "";
    const created = doc.fields.createdAt && doc.fields.createdAt.timestampValue;
    const item = el("li", "comment");
    const head = el("p", "comment__head");
    head.append(el("strong", "", text("name")));
    if (created) head.append(el("time", "", new Date(created).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })));

    const where = el("p", "moderate__essay", "On ");
    const link = el("a", "", titles[text("slug")] || text("slug"));
    link.href = `writeups/${encodeURIComponent(text("slug"))}.html`;
    where.append(link);

    const actions = el("div", "moderate__actions");
    const button = (label, className, onClick) => {
      const b = el("button", `btn btn--sm ${className}`, label);
      b.type = "button";
      b.addEventListener("click", onClick);
      actions.append(b);
    };
    if (view === "pending") button("Approve", "", () => act(item, setApproved(doc.name, true), "Comment published"));
    else button("Hide", "", () => act(item, setApproved(doc.name, false), "Moved back to waiting"));
    button("Delete", "btn--outline", () => {
      if (window.confirm("Delete this comment for good?")) act(item, { delete: doc.name }, "Comment deleted");
    });

    item.append(head, where, el("p", "comment__body", text("body")), actions);
    return item;
  };

  const load = async () => {
    const mine = ++request;
    list.replaceChildren();
    status.textContent = "Loading…";
    try {
      const rows = await post(`${api}:runQuery?key=${encodeURIComponent(key)}`, {
        structuredQuery: {
          from: [{ collectionId: "comments" }],
          where: { fieldFilter: { field: { fieldPath: "approved" }, op: "EQUAL", value: { booleanValue: view === "published" } } },
          limit: 300,
        },
      });
      if (mine !== request) return; // a newer view or a sign-out replaced this one
      const time = (d) => (d.fields.createdAt && d.fields.createdAt.timestampValue) || "";
      const docs = rows.filter((r) => r.document).map((r) => r.document).sort((a, b) => time(b).localeCompare(time(a)));
      list.replaceChildren(...docs.map(render));
      status.textContent = docs.length ? "" : view === "pending" ? "No comments waiting." : "No published comments yet.";
    } catch (error) {
      if (mine === request) explain(error, "Comments could not be loaded.");
    }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "Signing in…";
    try {
      const result = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
        email: form.elements.email.value.trim(),
        password: form.elements.password.value,
        returnSecureToken: true,
      });
      token = result.idToken;
    } catch {
      status.textContent = "Sign-in failed. Check your email and password.";
      return;
    }
    form.elements.password.value = "";
    form.hidden = true;
    panel.hidden = false;
    load();
  });

  views.forEach((chip) => chip.addEventListener("click", () => {
    view = chip.dataset.view;
    views.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    load();
  }));
  box.querySelector("[data-refresh]").addEventListener("click", load);
  box.querySelector("[data-signout]").addEventListener("click", () => signOut("Signed out."));
})();
