/* ==========================================================================
   Admin inbox: comments and contact messages (owner only)
   Uses the site sign-in (auth.js) to manage both in Firestore.
   firestore.rules decide who may do this; this page only asks.
   ========================================================================== */
(() => {
  "use strict";

  const box = document.querySelector("[data-moderate]");
  if (!box || !window.DC) return;

  const DC = window.DC || {};
  const { project, key } = box.dataset;
  const root = `projects/${project}/databases/(default)/documents`;
  const api = `https://firestore.googleapis.com/v1/${root}`;
  const titles = JSON.parse(box.querySelector("[data-titles]").textContent);
  const login = box.querySelector("[data-login]");
  const panel = box.querySelector("[data-panel]");
  const list = box.querySelector("[data-list]");
  const status = box.querySelector("[data-status]");
  const views = Array.from(box.querySelectorAll("[data-view]"));
  // Each view is one collection filtered on one true/false field.
  const VIEWS = {
    pending: { from: "comments", field: "approved", value: false, empty: "No comments waiting." },
    published: { from: "comments", field: "approved", value: true, empty: "No published comments yet." },
    new: { from: "messages", field: "handled", value: false, empty: "No new messages." },
    done: { from: "messages", field: "handled", value: true, empty: "No handled messages yet." },
  };
  let view = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : "pending";
  let request = 0;

  const post = async (url, body) => {
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${await DC.account.token()}` };
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
    return response.json();
  };

  const askToSignIn = (message) => {
    request += 1;
    list.replaceChildren();
    panel.hidden = true;
    login.hidden = false;
    status.textContent = message || "";
  };

  const explain = (error, fallback) => {
    if (error.status === 401) return askToSignIn("Please sign in again.");
    status.textContent = error.status === 403
      ? "Permission denied. This account is not the admin, or the latest firestore.rules are not published."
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

  const setFlag = (name, field, value) => ({
    update: { name, fields: { [field]: { booleanValue: value } } },
    updateMask: { fieldPaths: [field] },
    currentDocument: { exists: true },
  });

  const render = (doc) => {
    const text = (field) => (doc.fields[field] && doc.fields[field].stringValue) || "";
    const created = doc.fields.createdAt && doc.fields.createdAt.timestampValue;
    const isMessage = VIEWS[view].from === "messages";
    const item = el("li", "comment");
    const head = el("p", "comment__head");
    head.append(el("strong", "", text("name")));
    if (created) head.append(el("time", "", new Date(created).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })));

    const about = el("p", "moderate__essay");
    if (isMessage) {
      about.textContent = `${text("topic")} · ${text("email")}`;
    } else {
      const link = el("a", "", titles[text("slug")] || text("slug"));
      link.href = `writeups/${encodeURIComponent(text("slug"))}.html`;
      about.append("On ", link);
    }

    const actions = el("div", "moderate__actions");
    const button = (label, className, onClick) => {
      const b = el("button", `btn btn--sm ${className}`, label);
      b.type = "button";
      b.addEventListener("click", onClick);
      actions.append(b);
    };
    if (isMessage) {
      const reply = el("a", "btn btn--sm", "Reply");
      // Both parts are encoded, so a crafted address cannot add recipients or headers.
      const subject = "Re: " + text("topic") + " (Deep Calls)";
      reply.href = "mailto:" + encodeURIComponent(text("email")) + "?subject=" + encodeURIComponent(subject);
      actions.append(reply);
      if (view === "new") button("Mark handled", "btn--outline", () => act(item, setFlag(doc.name, "handled", true), "Moved to handled"));
      else button("Reopen", "btn--outline", () => act(item, setFlag(doc.name, "handled", false), "Moved back to new"));
    } else if (view === "pending") {
      button("Approve", "", () => act(item, setFlag(doc.name, "approved", true), "Comment published"));
    } else {
      button("Hide", "", () => act(item, setFlag(doc.name, "approved", false), "Moved back to waiting"));
    }
    const kind = isMessage ? "message" : "comment";
    button("Delete", "btn--outline", () => {
      if (window.confirm(`Delete this ${kind} for good?`)) act(item, { delete: doc.name }, `Deleted the ${kind}`);
    });

    item.append(head, about, el("p", "comment__body", text(isMessage ? "message" : "body")), actions);
    return item;
  };

  const load = async () => {
    const mine = ++request;
    const current = VIEWS[view];
    views.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.view === view)));
    list.replaceChildren();
    status.textContent = "Loading…";
    try {
      const rows = await post(`${api}:runQuery?key=${encodeURIComponent(key)}`, {
        structuredQuery: {
          from: [{ collectionId: current.from }],
          where: { fieldFilter: { field: { fieldPath: current.field }, op: "EQUAL", value: { booleanValue: current.value } } },
          limit: 300,
        },
      });
      if (mine !== request) return; // a newer view or a sign-out replaced this one
      const time = (d) => (d.fields.createdAt && d.fields.createdAt.timestampValue) || "";
      const docs = rows.filter((r) => r.document).map((r) => r.document).sort((a, b) => time(b).localeCompare(time(a)));
      list.replaceChildren(...docs.map(render));
      status.textContent = docs.length ? "" : current.empty;
    } catch (error) {
      if (mine === request) explain(error, "This list could not be loaded.");
    }
  };

  views.forEach((chip) => chip.addEventListener("click", () => {
    view = chip.dataset.view;
    load();
  }));
  box.querySelector("[data-refresh]").addEventListener("click", load);

  if (DC.account && DC.account.user()) {
    panel.hidden = false;
    load();
  } else {
    askToSignIn("");
  }
})();
