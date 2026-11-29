/* ==========================================================================
   Essay comments
   Stored in Cloud Firestore and reached through its REST API, so no
   third-party script runs on the page. New comments are saved unapproved;
   only approved ones can be read (enforced by firestore.rules).
   ========================================================================== */
(() => {
  "use strict";

  const box = document.querySelector("[data-comments]");
  if (!box) return;

  const DC = window.DC || {};
  const { project, key, slug, title, notify } = box.dataset;
  const root = `projects/${project}/databases/(default)/documents`;
  const api = `https://firestore.googleapis.com/v1/${root}`;
  const list = box.querySelector("[data-comments-list]");
  const status = box.querySelector("[data-comments-status]");
  const form = box.querySelector("[data-comment-form]");
  const submit = form.querySelector("[type=submit]");

  const post = async (url, body) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  };

  const equals = (field, value) => ({ fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value } });
  const text = (doc, field) => (doc.fields[field] && doc.fields[field].stringValue) || "";
  const time = (doc) => (doc.fields.createdAt && doc.fields.createdAt.timestampValue) || "";

  // textContent only: reader input is never treated as HTML.
  const render = (doc) => {
    const item = document.createElement("li");
    item.className = "comment";
    const head = document.createElement("p");
    head.className = "comment__head";
    const name = document.createElement("strong");
    name.textContent = text(doc, "name");
    head.append(name);
    if (time(doc)) {
      const when = document.createElement("time");
      when.dateTime = time(doc);
      when.textContent = new Date(time(doc)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      head.append(when);
    }
    const body = document.createElement("p");
    body.className = "comment__body";
    body.textContent = text(doc, "body");
    item.append(head, body);
    return item;
  };

  const load = async () => {
    try {
      const rows = await post(`${api}:runQuery?key=${encodeURIComponent(key)}`, {
        structuredQuery: {
          from: [{ collectionId: "comments" }],
          where: { compositeFilter: { op: "AND", filters: [
            equals("slug", { stringValue: slug }),
            equals("approved", { booleanValue: true }),
          ] } },
          limit: 200,
        },
      });
      // Sorted here, oldest first, so the database needs no composite index.
      const docs = rows.filter((r) => r.document).map((r) => r.document).sort((a, b) => time(a).localeCompare(time(b)));
      list.replaceChildren(...docs.map(render));
      status.textContent = docs.length ? "" : "No comments yet. Be the first.";
    } catch {
      status.textContent = "Comments could not be loaded just now.";
    }
  };

  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.dataset.state === "loading") return;
    if (form.elements.website.value) return; // honeypot: only bots fill this in
    const name = form.elements.name.value.trim();
    const body = form.elements.body.value.trim();
    if (!name || body.length < 2) {
      if (DC.toast) DC.toast("Please add your name and a comment.");
      return;
    }

    submit.dataset.state = "loading";
    submit.setAttribute("aria-disabled", "true");
    try {
      await post(`${api}:commit?key=${encodeURIComponent(key)}`, {
        writes: [{
          update: {
            name: `${root}/comments/${newId()}`,
            fields: {
              slug: { stringValue: slug },
              name: { stringValue: name },
              body: { stringValue: body },
              approved: { booleanValue: false },
            },
          },
          updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
          currentDocument: { exists: false },
        }],
      });
      form.reset();
      if (DC.toast) DC.toast("Thank you. Your comment will appear once approved.");
      // Tell the author there is something to approve. A failure here loses nothing.
      post(`https://formsubmit.co/ajax/${notify}`, {
        _subject: `[Deep Calls] New comment to approve on "${title}"`,
        _captcha: "false",
        name,
        comment: body,
        essay: window.location.href.split("#")[0],
        approve: new URL("../moderate.html", window.location.href).href,
      }).catch(() => {});
    } catch {
      if (DC.toast) DC.toast("Your comment could not be posted. Please try again.");
    }
    submit.removeAttribute("data-state");
    submit.removeAttribute("aria-disabled");
  });

  const session = DC.account && DC.account.user();
  if (session && session.name) form.elements.name.value = session.name;

  load();
})();
