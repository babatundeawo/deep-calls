/* ==========================================================================
   Essay pages: reading progress and private notes for signed-in readers
   ========================================================================== */
(() => {
  "use strict";

  const box = document.querySelector("[data-notes-box]");
  const prose = document.querySelector("[data-prose]");
  const DC = window.DC;
  if (!box || !prose || !DC || !DC.account || !DC.account.user()) return;

  const account = DC.account;
  const slug = box.dataset.slug;
  const form = box.querySelector("form");
  const field = form.elements.note;
  const button = form.querySelector("[type=submit]");
  const status = box.querySelector("[data-note-status]");
  box.querySelector("[data-note-guest]").hidden = true;
  form.hidden = false;

  let stored = null; // progress already in the account; null until known
  let furthest = 0;
  let clean = "";

  const measure = () => {
    const rect = prose.getBoundingClientRect();
    const total = rect.height - window.innerHeight * 0.6;
    // Short essays that never scroll count as read once their end is on screen.
    const done = total > 0 ? -rect.top / total : rect.bottom <= window.innerHeight ? 1 : 0;
    furthest = Math.max(furthest, Math.round(Math.min(1, Math.max(0, done)) * 100));
  };

  // Progress only ever moves forward.
  const record = (leaving) => {
    if (stored === null || !account.user()) return;
    const next = Math.max(1, furthest);
    if (next <= stored || (!leaving && next - stored < 10 && next < 100)) return;
    const before = stored;
    stored = next;
    account.saveEssay(slug, { progress: next }, { keepalive: true }).catch(() => { stored = before; });
  };

  let ticking = false;
  window.addEventListener("scroll", () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(() => { measure(); record(false); ticking = false; });
    }
  }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") record(true); });

  field.disabled = true;
  button.disabled = true;
  status.textContent = "Loading your note…";
  account.getEssay(slug).then((doc) => {
    stored = doc.progress;
    clean = doc.note;
    field.value = doc.note;
    field.disabled = false;
    button.disabled = false;
    status.textContent = "";
    measure();
    record(true);
  }).catch(() => {
    // Leave the box locked so an existing note cannot be overwritten with a blank one.
    status.textContent = "Your note could not be loaded. Refresh the page to try again.";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const note = field.value;
    status.textContent = "Saving…";
    try {
      await account.saveEssay(slug, { note });
      clean = note;
      status.textContent = "Note saved.";
    } catch {
      status.textContent = "Your note was not saved. Check your connection and try again.";
    }
  });

  window.addEventListener("beforeunload", (event) => {
    if (!field.disabled && field.value !== clean) event.preventDefault();
  });
})();
