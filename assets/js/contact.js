/* ==========================================================================
   Contact form
   Deep Calls is a static site with no server, so messages are delivered to the
   author's inbox by FormSubmit (formsubmit.co). If delivery fails, the reader
   is offered their own mail app or a copy of the message instead.
   ========================================================================== */
(() => {
  "use strict";

  const form = document.querySelector("[data-contact-form]");
  if (!form) return;

  const to = form.dataset.to;
  const fields = {
    name: form.querySelector("#name"),
    email: form.querySelector("#email"),
    message: form.querySelector("#message"),
  };
  const topic = form.querySelector("#topic");
  const submit = form.querySelector("[type=submit]");
  const sent = document.querySelector("[data-sent]");
  const honey = form.querySelector("[name=_honey]");
  const DC = window.DC || {};
  let sending = false;

  form.noValidate = true; // the messages below replace the browser's own bubbles

  const setError = (input, message) => {
    const field = input.closest(".field");
    const error = field.querySelector(".field__error");
    field.dataset.invalid = message ? "true" : "false";
    input.setAttribute("aria-invalid", message ? "true" : "false");
    if (error) error.textContent = message;
  };

  const rules = {
    name: (v) => (v.trim() ? "" : "Please enter your name."),
    email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? "" : "Please enter a valid email address."),
    message: (v) => (v.trim().length >= 5 ? "" : "Please write a short message."),
  };

  Object.entries(fields).forEach(([key, input]) => {
    input.addEventListener("blur", () => { if (input.value) setError(input, rules[key](input.value)); });
    input.addEventListener("input", () => {
      if (input.closest(".field").dataset.invalid === "true") setError(input, rules[key](input.value));
    });
  });

  const compose = () => {
    const name = fields.name.value.trim();
    const email = fields.email.value.trim();
    const subject = `[Deep Calls] ${topic.value} — from ${name}`;
    const body = `${fields.message.value.trim()}\n\n— ${name} (${email})`;
    return { subject, body, href: `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    let firstInvalid = null;
    Object.entries(fields).forEach(([key, input]) => {
      const message = rules[key](input.value);
      setError(input, message);
      if (message && !firstInvalid) firstInvalid = input;
    });
    if (firstInvalid) {
      firstInvalid.focus();
      if (DC.toast) DC.toast("Please check the highlighted fields.");
      return;
    }

    send();
  });

  const showResult = (ok, message) => {
    if (!sent) return;
    const notice = sent.querySelector("[data-sent-notice]");
    notice.className = `notice notice--${ok ? "success" : "error"}`;
    sent.querySelector("[data-sent-text]").textContent = ok
      ? "Message sent. Thank you, you should hear back within a few days."
      : "Your message could not be sent from this page. It is still in the form, and you can send it another way.";
    sent.querySelector("[data-sent-fallback]").hidden = ok;
    sent.querySelector("[data-mailto]").href = message.href;
    sent.querySelector("[data-copy-message]").onclick = async () => {
      const copied = DC.copyText ? await DC.copyText(`To: ${to}\nSubject: ${message.subject}\n\n${message.body}`) : false;
      if (DC.toast) DC.toast(copied ? "Message copied" : "Couldn’t copy. Select the text in the box instead.");
    };
    sent.dataset.show = "true";
    sent.focus();
  };

  const send = async () => {
    if (sending) return;
    sending = true;
    const message = compose();
    submit.dataset.state = "loading";
    submit.setAttribute("aria-disabled", "true");
    if (sent) sent.dataset.show = "false";

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    let ok = false;
    try {
      const response = await fetch(`https://formsubmit.co/ajax/${to}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: fields.name.value.trim(),
          email: fields.email.value.trim(),
          topic: topic.value,
          message: fields.message.value.trim(),
          _subject: message.subject,
          _template: "table",
          _captcha: "false",
          _honey: honey ? honey.value : "",
        }),
        signal: abort.signal,
      });
      const result = await response.json();
      // FormSubmit answers 200 with success "false" for, e.g., an address not yet activated.
      ok = response.ok && String(result.success) === "true";
    } catch {
      ok = false;
    }
    clearTimeout(timer);
    sending = false;
    submit.removeAttribute("data-state");
    submit.removeAttribute("aria-disabled");
    if (ok) form.reset();
    showResult(ok, message);
  };
})();
