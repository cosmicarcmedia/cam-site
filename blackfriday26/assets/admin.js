/* Approval dashboard. The key comes from ?k= in the URL and goes to the API in a header. Everything is rendered
   with textContent, never innerHTML, so reservation answers cannot inject markup. */
(function () {
  "use strict";
  var KEY = new URLSearchParams(location.search).get("k") || "";
  var state = { rows: [], cfg: {}, filter: "all", confirming: null, busy: false, offset: 0 };
  var listEl = document.getElementById("list"), cfgEl = document.getElementById("cfg"), filtersEl = document.getElementById("filters"), toastEl = document.getElementById("toast");

  var FILTERS = [
    ["all", "All"], ["decide", "To decide"], ["calls", "Calls"], ["scripts", "Scripts"], ["charged", "Charged"], ["closed", "Declined or expired"]
  ];
  var DECIDE = ["reserved", "new", "card_held", "call_pending", "call_done"];
  var CALLS = ["call_pending", "call_done"];
  var WARN_MS = 2 * 86400000; // warn when the card hold has two days or less left
  var SCRIPTS = ["scripts_requested", "scripts_ready", "scripts_sent"];
  var CHARGED = ["approved_charged", "confirmed_charged"];
  var CLOSED = ["declined", "expired"];
  var CHARGEABLE = ["reserved", "new", "card_held", "call_pending", "call_done", "scripts_requested", "scripts_ready", "scripts_sent"];
  var CALLABLE = ["reserved", "new", "card_held", "call_pending"];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function money(n) { return "$" + Number(n).toLocaleString("en-US"); }
  function cents(c) { return "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function when(iso) { if (!iso) return ""; var d = new Date(iso); return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function toast(msg, bad) {
    toastEl.textContent = msg; toastEl.className = "toast" + (bad ? " err" : ""); toastEl.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.hidden = true; }, bad ? 9000 : 5000);
  }

  function api(method, body) {
    return fetch("/api/admin", {
      method: method, cache: "no-store", referrerPolicy: "no-referrer",
      headers: { "X-Admin-Key": KEY, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "bad_response" }; }).then(function (j) { j._status = r.status; return j; }); });
  }

  function load() {
    return api("GET").then(function (j) {
      if (!j.ok) { listEl.replaceChildren(el("p", "empty", j._status === 401 ? "Wrong or missing key." : "Could not load: " + (j.error || "error"))); return; }
      state.rows = j.reservations; state.cfg = j.config; state.offset = typeof j.now === "number" ? j.now - Date.now() : 0; render();
    }).catch(function () { listEl.replaceChildren(el("p", "empty", "Could not reach the server.")); });
  }

  function chips() {
    var c = state.cfg, out = [];
    [["Stripe key", c.stripe], ["Mail webhook", c.mail_webhook], ["Booking URL", c.booking_url], ["Call URL", c.call_url], ["Full price link", c.full_price_link]].forEach(function (p) {
      out.push(el("span", "chip " + (p[1] ? "on" : "off"), p[0] + (p[1] ? " set" : " not set")));
    });
    cfgEl.replaceChildren.apply(cfgEl, out);
  }
  function filterBar() {
    var btns = FILTERS.map(function (f) {
      var n = state.rows.filter(function (r) { return pass(r, f[0]); }).length;
      var b = el("button", f[0] === state.filter ? "on" : "", f[1] + " " + n);
      b.type = "button"; b.addEventListener("click", function () { state.filter = f[0]; state.confirming = null; render(); });
      return b;
    });
    filtersEl.replaceChildren.apply(filtersEl, btns);
  }
  function pass(r, f) {
    if (f === "all") return true;
    if (f === "decide") return DECIDE.indexOf(r.status) !== -1;
    if (f === "calls") return CALLS.indexOf(r.status) !== -1;
    if (f === "scripts") return SCRIPTS.indexOf(r.status) !== -1;
    if (f === "charged") return CHARGED.indexOf(r.status) !== -1;
    return CLOSED.indexOf(r.status) !== -1;
  }

  /* Days left on the 7 day card hold. Returns null for rows with no live hold to count. */
  function holdLeft(r) {
    if (!r.hold_expires_at) return null;
    var ms = Date.parse(r.hold_expires_at) - (Date.now() + state.offset);
    var label;
    if (ms <= 0) label = "none";
    else if (ms < 86400000) { var h = Math.max(1, Math.floor(ms / 3600000)); label = h + (h === 1 ? " hour" : " hours"); }
    else { var d = Math.floor(ms / 86400000); label = d + (d === 1 ? " day" : " days"); }
    var text = ms <= 0 ? "Hold has run out" : label + " left on the hold";
    if (r.hold_basis === "estimated") text += " (counted from the reservation, card not seen yet)";
    return { ms: ms, label: label, text: text, warn: ms <= WARN_MS };
  }
  function holdText(r) {
    if (!state.cfg.stripe) return "Stripe key not set";
    var m = { none: "No card hold seen yet", held: "Card held" + (r.hold_amount_cents ? " (" + cents(r.hold_amount_cents) + ")" : "") + (r.hold_expires_at ? ", expires about " + when(r.hold_expires_at) : ""), captured: "Charged" + (r.hold_amount_cents ? " (" + cents(r.hold_amount_cents) + ")" : ""), released: "Hold released", expired: "Hold expired", pending: "Checkout in progress" };
    return m[r.hold_state] || r.hold_state;
  }
  function row(dl, label, node) { dl.appendChild(el("dt", null, label)); var dd = el("dd"); if (typeof node === "string") dd.textContent = node; else dd.appendChild(node); dl.appendChild(dd); }
  function link(href, text) { var a = el("a", null, text); a.href = href; return a; }

  function actionsFor(r) {
    var list = [], c = state.cfg;
    var noStripe = c.stripe ? "" : "Stripe key not set";
    var chargeable = CHARGEABLE.indexOf(r.status) !== -1;
    var amount = r.hold_amount_cents ? cents(r.hold_amount_cents) : money(r.total_usd) + " plus tax and card fee";
    if (CALLABLE.indexOf(r.status) !== -1) {
      var noCall = c.call_url ? "" : "CALL_URL is not set";
      list.push({ key: "send_call_invite", label: r.status === "call_pending" ? "Resend call invite" : "Send call invite", cls: "", disabled: noCall, ask: "Email " + r.email + " the link to book the 15-minute call?" });
      list.push({ key: "mark_call_done", label: "Mark call done", cls: "", disabled: "", ask: "Mark the call with " + r.name + " as done? Nothing is charged." });
    }
    if (chargeable) {
      var why = noStripe || (r.hold_state === "expired" ? "Hold expired" : r.hold_state === "released" ? "Hold released" : "");
      list.push({ key: "approve", label: "Approve and charge", cls: "go", disabled: why, ask: "Charge " + amount + " to " + r.name + "'s card now, and email the booking link?" });
    }
    if (r.status === "reserved" || r.status === "new" || r.status === "card_held") {
      list.push({ key: "request_scripts", label: "Send sample scripts", cls: "", disabled: "", ask: "Mark " + r.business + " for 4 sample scripts? Nothing is charged." });
    }
    if (r.status === "scripts_ready") {
      list.push({ key: "send_scripts", label: "Send scripts email", cls: "go", disabled: "", ask: "Email " + r.email + " the link to their sample scripts?" });
    }
    if (r.status === "scripts_sent") {
      list.push({ key: "send_scripts", label: "Resend scripts email", cls: "", disabled: "", ask: "Email " + r.email + " the scripts link again?" });
    }
    if (["declined", "approved_charged", "confirmed_charged"].indexOf(r.status) === -1) {
      list.push({ key: "decline", label: "Decline", cls: "bad", disabled: noStripe, ask: "Release the card hold for " + r.business + "? They pay nothing and get no email." });
    }
    return list;
  }

  function card(r) {
    var c = el("article", "card");
    var top = el("div", "row1");
    var h = el("h2", null, r.business);
    top.appendChild(h); top.appendChild(el("span", "when", when(r.created_at)));
    c.appendChild(top);
    var hl0 = holdLeft(r);
    var tags = el("div", "tags");
    tags.appendChild(el("span", "tag s-" + r.status, r.status));
    if (state.cfg.stripe) tags.appendChild(el("span", "tag hold-" + r.hold_state, holdText(r)));
    if (hl0) tags.appendChild(el("span", "tag left" + (hl0.warn ? " warn" : ""), hl0.ms <= 0 ? "hold ran out" : hl0.label + " left"));
    if (r.phase === "after") tags.appendChild(el("span", "tag", "regular price"));
    c.appendChild(tags);
    if (hl0 && hl0.warn) {
      c.className += " urgent";
      c.appendChild(el("div", "attn", hl0.ms <= 0
        ? "The 7 day hold has run out. Refresh holds to see where it stands. If it expired, the card cannot be charged and the person needs a new link."
        : "Hold expires in " + hl0.label + ". Do the call and approve before then, or the card cannot be charged."));
    }
    if (r.attention) c.appendChild(el("div", "attn", "Needs you: " + r.attention));

    var dl = el("dl", "f");
    row(dl, "Name", r.name);
    row(dl, "Phone", link("tel:" + r.phone.replace(/[^0-9+]/g, ""), r.phone));
    row(dl, "Email", link("mailto:" + r.email, r.email));
    row(dl, "Handle", r.social);
    row(dl, "On camera", r.on_camera);
    row(dl, "What they do", r.what_it_does);
    row(dl, "Known for", r.known_for);
    row(dl, "Tier", (r.tier === "reels_only" ? "Reels Only" : r.tier === "reels_posting" ? "Reels + Posting" : "Regular price") + ", " + r.sessions + (r.sessions === 1 ? " session" : " sessions"));
    var a = el("span", "amt", money(r.total_usd)); row(dl, "Amount", a);
    row(dl, "Card hold", holdText(r));
    var hl = holdLeft(r); if (hl) row(dl, "Hold left", hl.text);
    if (r.call_invited_at) row(dl, "Call invite sent", when(r.call_invited_at));
    if (r.call_done_at) row(dl, "Call done", when(r.call_done_at));
    c.appendChild(dl);

    if (r.token && r.has_scripts) {
      var p = el("div", "mini"); var pb = el("button", null, "Preview scripts page"); pb.type = "button";
      pb.addEventListener("click", function () { window.open("/s/" + r.token, "_blank", "noopener,noreferrer"); });
      p.appendChild(pb); c.appendChild(p);
    }
    if (r.status === "scripts_requested") c.appendChild(el("p", "why", "Waiting on 4 scripts. Load them with admin.sh scripts-load " + r.id + " file.md"));

    var acts = actionsFor(r);
    if (state.confirming && state.confirming.id === r.id) {
      var a2 = acts.filter(function (x) { return x.key === state.confirming.key; })[0];
      if (a2) {
        var box = el("div", "confirm"); box.appendChild(el("p", null, a2.ask));
        var bar = el("div", "acts");
        var yes = el("button", "go", "Yes, do it"); yes.type = "button"; yes.disabled = state.busy;
        yes.addEventListener("click", function () { run(r, a2); });
        var no = el("button", null, "Cancel"); no.type = "button"; no.addEventListener("click", function () { state.confirming = null; render(); });
        bar.appendChild(yes); bar.appendChild(no); box.appendChild(bar); c.appendChild(box);
        return c;
      }
    }
    if (acts.length) {
      var bar2 = el("div", "acts");
      acts.forEach(function (x) {
        var b = el("button", x.cls, x.label); b.type = "button"; b.disabled = !!x.disabled;
        b.addEventListener("click", function () { state.confirming = { id: r.id, key: x.key }; render(); });
        bar2.appendChild(b);
        if (x.disabled) bar2.appendChild(el("p", "why", x.label + ": " + x.disabled));
      });
      c.appendChild(bar2);
    }

    var mail = mailBox(r); if (mail) c.appendChild(mail);
    return c;
  }

  function mailBox(r) {
    var s = r.email_state; if (!s) return null;
    var box = el("details", "mail"); if (s !== "sent") box.open = true;
    var label = { sent: "Email sent", pending_email: "Email waiting. MAIL_WEBHOOK_URL is not set, so copy this and send it yourself.", failed: "The mail webhook did not accept this email. Copy it or resend.", blocked_no_booking_url: "Booking email blocked. BOOKING_URL is not set.", blocked_no_call_url: "Call invite blocked. CALL_URL is not set." }[s] || s;
    box.appendChild(el("summary", null, label));
    if (r.pending_email) {
      box.appendChild(el("p", null, "To: " + r.pending_email.to));
      box.appendChild(el("p", null, "Subject: " + r.pending_email.subject));
      box.appendChild(el("pre", null, r.pending_email.body));
    }
    var m = el("div", "mini");
    if (r.pending_email) {
      var cp = el("button", null, "Copy text"); cp.type = "button";
      cp.addEventListener("click", function () {
        var t = "Subject: " + r.pending_email.subject + "\n\n" + r.pending_email.body;
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast("Copied."); }, function () { toast("Copy blocked by the browser. Select the text and copy it.", true); });
      });
      m.appendChild(cp);
    }
    if (s === "pending_email" || s === "failed") {
      var ms = el("button", null, "Mark as sent"); ms.type = "button";
      ms.addEventListener("click", function () { run(r, { key: "email_sent" }); }); m.appendChild(ms);
    }
    if ((s === "blocked_no_booking_url" || s === "failed") && CHARGED.indexOf(r.status) !== -1) {
      var sb = el("button", null, "Send booking email"); sb.type = "button"; sb.disabled = !state.cfg.booking_url;
      sb.addEventListener("click", function () { run(r, { key: "send_booking_email" }); }); m.appendChild(sb);
      if (!state.cfg.booking_url) m.appendChild(el("p", "why", "Send booking email: BOOKING_URL is not set"));
    }
    if (m.childNodes.length) box.appendChild(m);
    return box;
  }

  function run(r, a) {
    if (state.busy) return;
    state.busy = true; render();
    api("POST", { action: a.key, id: r.id }).then(function (j) {
      state.busy = false; state.confirming = null;
      if (j.ok) toast(j.message || "Done."); else toast(j.message || ("Failed: " + (j.error || "error")), true);
      return load();
    }).catch(function () { state.busy = false; toast("Could not reach the server.", true); render(); });
  }

  function render() {
    chips(); filterBar();
    var rows = state.rows.filter(function (r) { return pass(r, state.filter); });
    if (!rows.length) { listEl.replaceChildren(el("p", "empty", state.rows.length ? "Nothing in this view." : "No reservations yet.")); return; }
    listEl.replaceChildren.apply(listEl, rows.map(card));
  }

  document.getElementById("b-reload").addEventListener("click", function () { load().then(function () { toast("Reloaded."); }); });
  document.getElementById("b-refresh").addEventListener("click", function () {
    if (!state.cfg.stripe) { toast("Stripe key not set", true); return; }
    api("POST", { action: "refresh" }).then(function (j) {
      if (j.ok) toast("Checked " + j.checked + " reservations, " + j.found + " with a card, " + j.changed + " updated."); else toast(j.message || ("Failed: " + (j.error || "error")), true);
      return load();
    });
  });
  if (!KEY) { listEl.replaceChildren(el("p", "empty", "Missing key.")); return; }
  load();
})();
