/* ==========================================================================
   Reader accounts (every page)
   Firebase Authentication and Firestore through their REST APIs, so no
   third-party script runs. The sign-in session is kept in this browser.
   What each person may read or change is decided by firestore.rules.
   ========================================================================== */
(() => {
  "use strict";

  const DC = window.DC;
  const { fbProject: project, fbKey: key } = document.documentElement.dataset;
  if (!DC || !project || !key) return;

  const SESSION = "deepcalls-session";
  const SYNCED = "deepcalls-synced";
  const root = `projects/${project}/databases/(default)/documents`;
  const api = `https://firestore.googleapis.com/v1/${root}`;
  const identity = (method) => `https://identitytoolkit.googleapis.com/v1/accounts:${method}?key=${encodeURIComponent(key)}`;

  const user = () => {
    try { return JSON.parse(DC.store.get(SESSION)) || null; } catch { return null; }
  };
  const keep = (session) => DC.store.set(SESSION, session ? JSON.stringify(session) : "null");

  const call = async (url, options) => {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = String((data.error && data.error.message) || "").split(" ")[0];
      throw Object.assign(new Error(code || `HTTP ${response.status}`), { status: response.status, code });
    }
    return data;
  };
  const json = (body, headers) => ({ method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

  const start = (data, name) => {
    const session = {
      uid: data.localId,
      email: data.email,
      name: name || data.displayName || "",
      idToken: data.idToken,
      refresh: data.refreshToken,
      expires: Date.now() + Number(data.expiresIn || 3600) * 1000,
    };
    keep(session);
    return session;
  };

  const forget = () => {
    keep(null);
    try { sessionStorage.removeItem(SYNCED); } catch { /* ignore */ }
  };

  // Clear this reader's shelf too, so the next person on a shared device does not see it.
  const signOut = () => {
    forget();
    if (DC.shelf) DC.shelf.replace([]);
    DC.store.set("deepcalls-last", "null");
  };

  const token = async () => {
    const session = user();
    if (!session) throw Object.assign(new Error("Signed out"), { status: 401 });
    if (session.expires - Date.now() > 60000) return session.idToken;
    try {
      const data = await call(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: session.refresh }),
      });
      keep({ ...session, idToken: data.id_token, refresh: data.refresh_token, expires: Date.now() + Number(data.expires_in) * 1000 });
      return data.id_token;
    } catch (error) {
      // 400 means the session was revoked or the account removed; anything else may be a poor connection.
      if (error.status === 400) { forget(); error.status = 401; }
      throw error;
    }
  };

  const authed = async () => ({ Authorization: `Bearer ${await token()}` });

  /* ---- One document per essay: users/{uid}/essays/{slug} ---- */
  const decode = (doc) => {
    const f = doc.fields || {};
    return {
      slug: doc.name.split("/").pop(),
      progress: Number((f.progress && f.progress.integerValue) || 0),
      saved: Boolean(f.saved && f.saved.booleanValue),
      note: (f.note && f.note.stringValue) || "",
      updated: (f.updatedAt && f.updatedAt.timestampValue) || "",
    };
  };

  const listEssays = async () => {
    const headers = await authed();
    const data = await call(`${api}/users/${user().uid}/essays?pageSize=300`, { headers });
    return (data.documents || []).map(decode);
  };

  const getEssay = async (slug) => {
    const headers = await authed();
    try {
      return decode(await call(`${api}/users/${user().uid}/essays/${encodeURIComponent(slug)}`, { headers }));
    } catch (error) {
      if (error.status === 404) return { slug, progress: 0, saved: false, note: "", updated: "" };
      throw error;
    }
  };

  const wrap = { progress: (v) => ({ integerValue: String(v) }), saved: (v) => ({ booleanValue: v }), note: (v) => ({ stringValue: v }) };

  // Only the fields passed in are changed.
  const saveEssay = async (slug, changes, extra) => {
    const headers = await authed();
    const names = Object.keys(changes);
    await call(`${api}:commit`, {
      ...json({
        writes: [{
          update: { name: `${root}/users/${user().uid}/essays/${slug}`, fields: Object.fromEntries(names.map((n) => [n, wrap[n](changes[n])])) },
          updateMask: { fieldPaths: names },
          updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
        }],
      }, headers),
      ...extra,
    });
  };

  /* ---- Saved essays follow the account ---- */
  const syncShelf = async (force) => {
    if (!user() || !DC.shelf) return;
    try {
      if (!force && Date.now() - Number(sessionStorage.getItem(SYNCED) || 0) < 60000) return;
    } catch { /* storage unavailable: sync anyway */ }
    const docs = await listEssays();
    DC.shelf.replace(docs.filter((d) => d.saved).map((d) => d.slug));
    try { sessionStorage.setItem(SYNCED, String(Date.now())); } catch { /* ignore */ }
  };

  // On sign-in, essays saved before signing in are added to the account.
  const adopt = async () => {
    if (!DC.shelf) return;
    await Promise.all(DC.shelf.list().map((slug) => saveEssay(slug, { saved: true })));
    await syncShelf(true);
  };

  const signIn = async (email, password) => {
    start(await call(identity("signInWithPassword"), json({ email, password, returnSecureToken: true })));
    await adopt().catch(() => {});
  };

  const signUp = async (name, email, password) => {
    const data = await call(identity("signUp"), json({ email, password, returnSecureToken: true }));
    start(data, name);
    await call(identity("update"), json({ idToken: data.idToken, displayName: name })).catch(() => {});
    await adopt().catch(() => {});
  };

  const reset = (email) => call(identity("sendOobCode"), json({ requestType: "PASSWORD_RESET", email }));

  const deleteAccount = async (password) => {
    // Signing in again proves it is really you; Firebase requires a recent sign-in.
    start(await call(identity("signInWithPassword"), json({ email: user().email, password, returnSecureToken: true })), user().name);
    const docs = await listEssays();
    const headers = await authed();
    if (docs.length) {
      await call(`${api}:commit`, json({ writes: docs.map((d) => ({ delete: `${root}/users/${user().uid}/essays/${d.slug}` })) }, headers));
    }
    await call(identity("delete"), json({ idToken: await token() }));
    signOut();
  };

  // The rules let only the owner read these, so the query doubles as the admin check.
  const waiting = async (collectionId, field) => {
    const headers = await authed();
    try {
      const rows = await call(`${api}:runQuery`, json({
        structuredQuery: {
          from: [{ collectionId }],
          where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { booleanValue: false } } },
          limit: 300,
        },
      }, headers));
      return rows.filter((r) => r.document).length;
    } catch (error) {
      if (error.status === 403) return null; // not the admin, or rules not yet published
      throw error;
    }
  };
  const pendingComments = () => waiting("comments", "approved");
  const newMessages = () => waiting("messages", "handled");

  DC.account = { user, token, signIn, signUp, signOut, reset, deleteAccount, listEssays, getEssay, saveEssay, syncShelf, pendingComments, newMessages };

  if (DC.shelf) {
    DC.shelf.onToggle((slug, on) => {
      if (user()) saveEssay(slug, { saved: on }).catch(() => DC.toast("Saved on this device only. Check your connection."));
    });
  }
  document.querySelectorAll("[data-account-link]").forEach((link) => {
    const session = user();
    if (!session) return;
    link.dataset.signedIn = "true";
    link.setAttribute("aria-label", "My account");
  });
  syncShelf().catch(() => {});
})();
