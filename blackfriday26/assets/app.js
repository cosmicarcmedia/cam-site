/* Black Friday 2026: countdown, reservation form, example reels. No dependencies. */
(function () {
  "use strict";

  var END = Date.parse("2026-12-01T05:59:00Z"); // Monday 2026-11-30 11:59 PM Central (UTC-6)
  var TIERS = {
    reels_only: { name: "Reels Only", price: 397 },
    reels_posting: { name: "Reels + Posting", price: 797 },
    full_price: { name: "Regular price", price: 1250 }
  };
  var PREVIEW_AFTER = /[?&]preview_after=1(&|$)/.test(location.search); // honored by the server on the preview environment only
  var QS = PREVIEW_AFTER ? "?preview_after=1" : "";
  var offset = 0; // server time minus local time, in ms
  var phase = "bf"; // "bf" before the deadline, "after" once the Black Friday price has ended
  var synced = false; // true once the server clock is read (or the read has failed), so a wrong visitor clock never ends the sale early
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function money(n) { return "$" + n.toLocaleString("en-US"); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function now() { return Date.now() + offset; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- countdown ---------- */
  var cds = $$("[data-countdown]");
  function paintCountdown(left) {
    var s = Math.floor(left / 1000);
    var d = Math.floor(s / 86400);
    var h = Math.floor((s % 86400) / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    cds.forEach(function (el) {
      var html;
      if (el.classList.contains("mini")) {
        html = "<span><b>" + d + "d " + pad(h) + ":" + pad(m) + ":" + pad(sec) + "</b></span>";
      } else {
        html =
          "<span><b>" + d + "</b><i>days</i></span><span class=\"sep\">:</span>" +
          "<span><b>" + pad(h) + "</b><i>hours</i></span><span class=\"sep\">:</span>" +
          "<span><b>" + pad(m) + "</b><i>minutes</i></span><span class=\"sep\">:</span>" +
          "<span><b>" + pad(sec) + "</b><i>seconds</i></span>";
      }
      el.innerHTML = html;
    });
  }
  function setPhase(p) {
    if (p === phase && document.documentElement.classList.contains("after") === (p === "after")) return;
    phase = p;
    document.documentElement.classList.toggle("after", p === "after");
    if (typeof paintTotal === "function" && form) paintTotal();
  }
  function tick() {
    var left = END - now();
    if (left <= 0) { if (synced) setPhase("after"); return; }
    if (phase === "bf" && !PREVIEW_AFTER) paintCountdown(left);
  }

  /* ---------- reservation dialog ---------- */
  var dlg = $("#reserve");
  var form = $("#rv-form");
  var states = { form: $("#rv-formstate"), done: $("#rv-done") };
  var lastFocus = null;

  function showState(name) {
    Object.keys(states).forEach(function (k) { if (states[k]) states[k].hidden = k !== name; });
  }
  function checkedValue(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }
  function paintTotal() {
    var tier = phase === "after" ? TIERS.full_price : (TIERS[checkedValue("tier")] || TIERS.reels_only);
    var q = phase === "after" ? 1 : (parseInt(checkedValue("sessions"), 10) || 1);
    $("#rv-total").innerHTML = "<strong>" + money(tier.price * q) + "</strong>" +
      tier.name + ", " + q + (q === 1 ? " session" : " sessions") + ", " + (q * 12) + " reels";
  }
  function setRadio(name, value) {
    var el = form.querySelector('input[name="' + name + '"][value="' + value + '"]');
    if (el) el.checked = true;
  }
  function openReserve(tier) {
    showState("form");
    if (tier && TIERS[tier] && tier !== "full_price") setRadio("tier", tier);
    paintTotal();
    lastFocus = document.activeElement;
    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "");
    }
    document.body.classList.add("rv-open");
    dlg.scrollTop = 0;
    var panel = $(".rv-panel", dlg); if (panel) panel.scrollTop = 0;
  }
  function closeReserve() {
    if (typeof dlg.close === "function" && dlg.open) dlg.close();
    else dlg.removeAttribute("open");
    document.body.classList.remove("rv-open");
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
  }
  if (dlg && form) {
    document.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("[data-reserve]") : null;
      if (a) {
        e.preventDefault();
        openReserve(a.getAttribute("data-tier"));
        return;
      }
      var c = e.target.closest ? e.target.closest("[data-rv-close]") : null;
      if (c) { e.preventDefault(); closeReserve(); return; }
      if (e.target === dlg) closeReserve(); // click on the backdrop
    });
    dlg.addEventListener("close", function () { document.body.classList.remove("rv-open"); });
    dlg.addEventListener("cancel", function () { document.body.classList.remove("rv-open"); });
    form.addEventListener("change", function (e) {
      var n = e.target && e.target.name;
      if (n === "tier" || n === "sessions") paintTotal();
      if (n === "on_camera") { $("#rv-camnote").hidden = e.target.value !== "no"; clearErr("on_camera"); }
    });
    form.addEventListener("input", function (e) { if (e.target && e.target.name) clearErr(e.target.name); });
    form.addEventListener("submit", onSubmit);
    paintTotal();
    if (location.hash === "#reserve") openReserve();
  }

  var FIELD_LABELS = {
    name: "your name", business: "your business name", what_it_does: "what the business does",
    phone: "a phone number", email: "an email address", social: "your Instagram or Facebook handle",
    known_for: "what you want to be known for", on_camera: "yes or no"
  };
  var TEXT_FIELDS = ["name", "business", "what_it_does", "phone", "email", "social", "known_for"];
  var MAXLEN = { name: 100, business: 120, what_it_does: 300, phone: 30, email: 254, social: 100, known_for: 400 };

  function errEl(name) {
    var el = form.querySelector('[data-err="' + name + '"]');
    if (el) return el;
    var input = form.querySelector('[name="' + name + '"]');
    if (!input) return null;
    el = document.createElement("p");
    el.className = "err";
    el.setAttribute("data-err", name);
    el.hidden = true;
    input.parentNode.appendChild(el);
    return el;
  }
  function setErr(name, msg) {
    var el = errEl(name);
    if (el) { el.textContent = msg; el.hidden = false; }
    var input = form.querySelector('[name="' + name + '"]');
    if (input && input.type !== "radio") input.setAttribute("aria-invalid", "true");
  }
  function clearErr(name) {
    var el = form.querySelector('[data-err="' + name + '"]');
    if (el) el.hidden = true;
    var input = form.querySelector('[name="' + name + '"]');
    if (input) input.removeAttribute("aria-invalid");
    var top = $("#rv-error"); if (top) top.hidden = true;
  }
  function validate(data) {
    var bad = [];
    TEXT_FIELDS.forEach(function (k) {
      var v = (data[k] || "").trim();
      if (!v) { setErr(k, "Add " + FIELD_LABELS[k] + "."); bad.push(k); }
      else if (v.length > MAXLEN[k]) { setErr(k, "That's too long. " + MAXLEN[k] + " characters at most."); bad.push(k); }
    });
    if (data.email && bad.indexOf("email") === -1 && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email.trim())) {
      setErr("email", "Check the email address."); bad.push("email");
    }
    if (data.phone && bad.indexOf("phone") === -1 && data.phone.replace(/\D/g, "").length < 7) {
      setErr("phone", "Check the phone number."); bad.push("phone");
    }
    if (data.on_camera !== "yes" && data.on_camera !== "no") {
      setErr("on_camera", "Pick yes or no."); bad.push("on_camera");
    }
    return bad;
  }

  function onSubmit(e) {
    e.preventDefault();
    var data = phase === "after"
      ? { tier: "full_price", sessions: 1, on_camera: checkedValue("on_camera") }
      : { tier: checkedValue("tier"), sessions: parseInt(checkedValue("sessions"), 10), on_camera: checkedValue("on_camera") };
    TEXT_FIELDS.forEach(function (k) { data[k] = (form.elements[k].value || "").trim(); });
    data.website = form.elements.website.value || "";
    var topErr = $("#rv-error"); topErr.hidden = true;
    var bad = validate(data);
    if (bad.length) {
      var first = form.querySelector('[name="' + bad[0] + '"]');
      if (first && first.focus) first.focus();
      topErr.textContent = "A few fields need another look.";
      topErr.hidden = false;
      return;
    }
    var btn = $(".rv-submit", form);
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending";
    fetch((/(^|\.)cosmicarcmedia\.com$/.test(location.hostname) ? "https://cam-black-friday.pages.dev/" : "") + "api/reserve" + QS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "bad_response" }; }).then(function (j) { return { status: r.status, body: j }; });
    }).then(function (res) {
      btn.disabled = false; btn.textContent = label;
      if (res.body && res.body.ok) { done(data, res.body); return; }
      var err = (res.body && res.body.error) || "";
      if (err === "price_ended") {
        setPhase("after");
        topErr.textContent = "The Black Friday price has ended. The regular price is $1,250, and the form now shows that option. Check it and send it again.";
        topErr.hidden = false;
        return;
      }
      if (err === "invalid" && res.body.fields) {
        res.body.fields.forEach(function (k) { setErr(k, "Check this one."); });
        topErr.textContent = "A few fields need another look.";
      } else if (err === "too_many") {
        topErr.textContent = "Too many tries from this connection. Email landon@cosmicarcmedia.com and we'll sort it out.";
      } else {
        topErr.textContent = "Your reservation didn't go through. Try again, or email landon@cosmicarcmedia.com or call 325.812.4052.";
      }
      topErr.hidden = false;
    }).catch(function () {
      btn.disabled = false; btn.textContent = label;
      topErr.textContent = "Your reservation didn't go through. Check your connection and try again, or email landon@cosmicarcmedia.com or call 325.812.4052.";
      topErr.hidden = false;
    });
  }
  var NEXT_LINE = "Next: add your card to hold your spot. It's not charged until after your 15-minute call and Landon's approval.";
  function done(data, res) {
    var t = TIERS[data.tier];
    var go = $("#rv-go"), back = $("#rv-back");
    $("#rv-summary").textContent = t.name + (data.tier === "full_price" ? ", one session, " : ", " + data.sessions + (data.sessions === 1 ? " session" : " sessions") + ", ") +
      money(t.price * data.sessions) + " plus tax and the card fee at checkout.";
    if (res && res.url) {
      $("#rv-done-title").textContent = "One more step.";
      $("#rv-donemsg").textContent = NEXT_LINE;
      go.href = res.url; go.hidden = false; back.hidden = true;
      setTimeout(function () { window.location.assign(res.url); }, 1500);
    } else {
      $("#rv-done-title").textContent = "Reservation received.";
      $("#rv-donemsg").textContent = "Landon will follow up by email at the address you gave to set up a 15-minute call. Your card isn't charged.";
      go.hidden = true; back.hidden = false;
    }
    form.reset();
    paintTotal();
    $("#rv-camnote").hidden = true;
    showState("done");
    var panel = $(".rv-panel", dlg); if (panel) panel.scrollTop = 0;
    var h = $("#rv-done-title"); if (h && h.focus) h.focus();
  }

  /* ---------- example reels ---------- */
  var section = $("#examples");
  var row = $("#reel-row");
  var videos = [];

  function muteOthers(except) {
    videos.forEach(function (v) {
      if (v !== except) { v.muted = true; setHint(v); }
    });
  }
  function setHint(v) {
    var hint = v.parentNode.querySelector(".hint");
    if (!hint) return;
    hint.textContent = v.paused ? "Tap to play" : (v.muted ? "Tap for sound" : "Sound on");
  }
  function loadPoster(v) {
    var p = v.getAttribute("data-poster");
    if (p && !v.getAttribute("poster")) v.setAttribute("poster", p);
  }
  function loadVideo(v) {
    loadPoster(v);
    if (v.getAttribute("src")) return;
    v.setAttribute("src", v.getAttribute("data-src"));
    v.preload = "auto";
  }
  function useFull(v) {
    var f = v.getAttribute("data-full");
    if (!f || v.getAttribute("src") === f) return false;
    v.setAttribute("src", f); v.preload = "auto";
    try { v.currentTime = 0; } catch (e) {}
    v.load();
    return true;
  }
  function makePhone(kids) {
    function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
    var ph = el("div", "ph3"), rig = el("div", "ph3-rig"), face = el("div", "ph3-face"), scr = el("div", "ph3-screen");
    face.appendChild(el("div", "ph3-bezel"));
    kids.forEach(function (k) { scr.appendChild(k); });
    scr.appendChild(el("i", "ph3-isl"));
    face.appendChild(scr); rig.appendChild(face); ph.appendChild(rig);
    edgeIO(rig);
    return ph;
  }
  function buildReels(list) {
    list.forEach(function (ex, i) {
      var fig = document.createElement("figure");
      fig.className = "reel";
      fig.setAttribute("role", "listitem");
      if (ex.client) fig.setAttribute("data-client", ex.client);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ph3-hit";
      btn.setAttribute("aria-label", "Play with sound: " + ex.label);
      var v = document.createElement("video");
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
      v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
      v.preload = "none";
      v.width = 720; v.height = 1280;
      if (ex.poster) v.setAttribute("data-poster", ex.poster);
      v.setAttribute("data-src", ex.preview || ex.file);
      if (ex.preview) v.setAttribute("data-full", ex.file);
      var hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = reduceMotion ? "Tap to play" : "Tap for sound";
      var ph = makePhone([v, hint]); ph.appendChild(btn);
      var cap = document.createElement("figcaption");
      cap.textContent = ex.label;
      fig.appendChild(ph); fig.appendChild(cap);
      row.appendChild(fig);
      videos.push(v);

      btn.addEventListener("click", function () {
        loadVideo(v);
        if (useFull(v)) {
          muteOthers(v);
          v.muted = false;
          var pf = v.play(); if (pf && pf.catch) pf.catch(function () { v.muted = true; v.play().catch(function () {}); });
          setHint(v);
          return;
        }
        if (v.paused) {
          muteOthers(v);
          v.muted = false;
          var p = v.play(); if (p && p.catch) p.catch(function () { v.muted = true; v.play().catch(function () {}); });
        } else if (v.muted) {
          muteOthers(v);
          v.muted = false;
        } else {
          v.muted = true;
          if (reduceMotion) v.pause();
        }
        setHint(v);
      });
      v.addEventListener("play", function () { setHint(v); });
      v.addEventListener("pause", function () { setHint(v); });
    });

    if ("IntersectionObserver" in window) {
      var posterLoader = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { loadPoster(en.target); posterLoader.unobserve(en.target); } });
      }, { rootMargin: "400px 400px" });
      var loader = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { loadVideo(en.target); loader.unobserve(en.target); } });
      }, { rootMargin: "100px 100px" });
      var player = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting && en.intersectionRatio >= 0.6) {
            if (!reduceMotion) { loadVideo(v); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          } else if (!v.paused) {
            v.pause();
            if (!v.muted) { v.muted = true; }
          }
        });
      }, { threshold: [0, 0.6, 1] });
      videos.forEach(function (v) { posterLoader.observe(v); loader.observe(v); player.observe(v); });
    } else {
      videos.forEach(loadVideo);
    }
  }
  if (section && row) {
    fetch("examples.json?v=" + Math.floor(Date.now() / 60000), { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var list = j && j.examples ? j.examples.filter(function (x) { return x && x.file && x.label; }) : [];
        if (!list.length) return;
        section.hidden = false;
        buildReels(list);
      })
      .catch(function () {});

    var scroller = row;
    function step() { var f = row.querySelector(".reel"); return f ? f.getBoundingClientRect().width + 16 : 260; }
    var prev = $("[data-reel-prev]"), next = $("[data-reel-next]");
    if (prev) prev.addEventListener("click", function () { scroller.scrollBy({ left: -step() * 2, behavior: reduceMotion ? "auto" : "smooth" }); });
    if (next) next.addEventListener("click", function () { scroller.scrollBy({ left: step() * 2, behavior: reduceMotion ? "auto" : "smooth" }); });
  }

  /* ---------- thumbs down: drops in once when the problem section scrolls into view ---------- */
  var thumb = $(".thumb");
  if (thumb && !reduceMotion && "IntersectionObserver" in window) {
    thumb.classList.add("pre");
    var thumbIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { thumb.classList.remove("pre"); thumb.classList.add("in"); thumbIO.disconnect(); }
      });
    }, { threshold: 0.35 });
    thumbIO.observe(thumb.parentNode);
  }

  /* ---------- hero reels: muted loops that play only while on screen, started after the page has loaded ---------- */
  var heroVids = $$(".hero-reels video");
  if (heroVids.length && !reduceMotion && "IntersectionObserver" in window) {
    var startHero = function () {
      var hio = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting) {
            if (!v.getAttribute("src")) v.setAttribute("src", v.getAttribute("data-src"));
            var p = v.play(); if (p && p.catch) p.catch(function () {});
          } else { v.pause(); }
        });
      }, { threshold: 0.25 });
      heroVids.forEach(function (v) { v.muted = true; hio.observe(v); });
    };
    if (document.readyState === "complete") setTimeout(startHero, 300);
    else window.addEventListener("load", function () { setTimeout(startHero, 300); });
  }

  /* ---------- the twelve wall: fades in once, 40 ms apart ---------- */
  var wallGrid = $("#wall-grid");
  if (wallGrid && !reduceMotion && "IntersectionObserver" in window) {
    wallGrid.classList.add("pre");
    var wio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { wallGrid.classList.remove("pre"); wallGrid.classList.add("in"); wio.disconnect(); } });
    }, { threshold: 0.15 });
    wio.observe(wallGrid);
  }

  /* ---------- lightbox: a reel loads only when its tile is tapped ---------- */
  var lb = $("#lightbox"), lbv = $("#lb-video"), lbFocus = null;
  function lbCleanup() {
    if (!lbv) return;
    try { lbv.pause(); } catch (e) {}
    lbv.removeAttribute("src"); lbv.removeAttribute("poster"); lbv.load();
    document.body.classList.remove("lb-open");
  }
  function openLB(src, poster) {
    if (!lb || !lbv) return;
    muteOthers(null);
    lbFocus = document.activeElement;
    if (poster) lbv.setAttribute("poster", poster); else lbv.removeAttribute("poster");
    lbv.muted = false;
    lbv.setAttribute("src", src);
    if (typeof lb.showModal === "function") { if (!lb.open) lb.showModal(); } else lb.setAttribute("open", "");
    document.body.classList.add("lb-open");
    var pr = lbv.play(); if (pr && pr.catch) pr.catch(function () {});
  }
  function closeLB() {
    if (!lb) return;
    lbCleanup();
    if (typeof lb.close === "function" && lb.open) lb.close(); else lb.removeAttribute("open");
    if (lbFocus && lbFocus.focus) { try { lbFocus.focus({ preventScroll: true }); } catch (e) {} }
  }
  if (lb && lbv) {
    document.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[data-reel]") : null;
      if (t) { e.preventDefault(); openLB(t.getAttribute("data-reel"), t.getAttribute("data-poster")); return; }
      if (e.target.closest && e.target.closest("[data-lb-close]")) { e.preventDefault(); closeLB(); return; }
      if (e.target === lb) closeLB();
    });
    lb.addEventListener("close", lbCleanup);
    lb.addEventListener("cancel", function () { document.body.classList.remove("lb-open"); });
  }

  /* ---------- once-only entrances: how it works photos, price bars, session strips ---------- */
  function onceInView(els, thr, root) {
    if (!els.length) return;
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    els.forEach(function (el) { el.classList.add("pre"); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.remove("pre"); en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: thr, rootMargin: root || "0px" });
    els.forEach(function (el) { io.observe(el); });
  }
  onceInView($$(".how-pic img"), 0.2);
  onceInView($$("#price-reveal"), 0.6);
  onceInView($$(".rec3-steps .path"), 0.5);

  /* ---------- finished reel in the raw and finished pair: muted loop that plays while on screen ---------- */
  var baVids = $$(".ba video");
  baVids.forEach(function (v) { v.muted = true; });
  if (baVids.length) {
    var setPoster = function (v) { var pp = v.getAttribute("data-poster"); if (pp && !v.getAttribute("poster")) v.setAttribute("poster", pp); };
    if ("IntersectionObserver" in window) {
      var pio = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { setPoster(en.target); pio.unobserve(en.target); } });
      }, { rootMargin: "500px 0px" });
      baVids.forEach(function (v) { pio.observe(v); });
      if (!reduceMotion) {
        var bio = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            var v = en.target;
            if (en.isIntersecting) {
              setPoster(v);
              if (!v.getAttribute("src")) v.setAttribute("src", v.getAttribute("data-src"));
              var pl = v.play(); if (pl && pl.catch) pl.catch(function () {});
            } else { v.pause(); }
          });
        }, { threshold: 0.4 });
        baVids.forEach(function (v) { bio.observe(v); });
      }
    } else { baVids.forEach(setPoster); }
  }

  /* ---------- 3D phones: the machined edge is eight slices, added when a phone is near the screen ---------- */
  function addEdge(rig) {
    if (rig._e) return; rig._e = 1;
    var f = document.createDocumentFragment();
    for (var k = 1; k <= 8; k++) { var i = document.createElement("i"); i.className = "ph3-e"; i.style.setProperty("--k", k); f.appendChild(i); }
    rig.insertBefore(f, rig.firstChild);
  }
  var edgeObs = null;
  function edgeIO(rig) {
    if (!("IntersectionObserver" in window)) { addEdge(rig); return; }
    if (!edgeObs) edgeObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { addEdge(en.target); edgeObs.unobserve(en.target); } });
    }, { rootMargin: "700px 700px" });
    edgeObs.observe(rig);
  }
  $$(".ph3-rig").forEach(edgeIO);
  $$("#lightbox .ph3-rig").forEach(addEdge);

  /* hero fan: leans a few degrees with the pointer and with the scroll, only while the hero is in view. Reduced motion keeps the static tilt. */
  var fan = $(".hero-reels"), heroSec = $(".hero");
  if (fan && heroSec && !reduceMotion) {
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, near = true;
    var paintFan = function () {
      raf = 0;
      cx += (tx - cx) * 0.09; cy += (ty - cy) * 0.09;
      fan.style.setProperty("--px", cx.toFixed(3)); fan.style.setProperty("--py", cy.toFixed(3));
      if (Math.abs(tx - cx) > 0.002 || Math.abs(ty - cy) > 0.002) raf = requestAnimationFrame(paintFan);
    };
    var kickFan = function () { if (!raf) raf = requestAnimationFrame(paintFan); };
    var scrollFan = function () {
      var y = Math.min(1, Math.max(0, window.scrollY / 700));
      fan.style.setProperty("--sy", y.toFixed(3));
    };
    window.addEventListener("scroll", scrollFan, { passive: true }); scrollFan();
    if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      heroSec.addEventListener("pointermove", function (e) {
        var r = heroSec.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * 2; ty = ((e.clientY - r.top) / r.height - 0.5) * 2; kickFan();
      });
      heroSec.addEventListener("pointerleave", function () { tx = 0; ty = 0; kickFan(); });
    }
    // after the settle animation, the rigs follow the variables with no transition lag
    setTimeout(function () { $$(".hero-reels .ph3").forEach(function (p) { p.classList.add("live"); }); }, 2800);
  }

  /* ---------- boot ---------- */
  tick();
  setInterval(tick, 1000);

  // The server decides the phase and supplies the clock. The visitor's own clock is only a fallback.
  function fromServer(j) {
    if (j && typeof j.now === "number") offset = j.now - Date.now();
    synced = true;
    setPhase(j && j.phase === "after" ? "after" : "bf");
    tick();
  }
  try {
    fetch((/(^|\.)cosmicarcmedia\.com$/.test(location.hostname) ? "https://cam-black-friday.pages.dev/" : "") + "api/state" + QS, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) fromServer(j); else { synced = true; setPhase(Date.now() > END ? "after" : "bf"); tick(); } })
      .catch(function () { synced = true; setPhase(Date.now() > END ? "after" : "bf"); tick(); });
  } catch (e) { synced = true; }
  setTimeout(function () { if (!synced) { synced = true; setPhase(Date.now() > END ? "after" : "bf"); tick(); } }, 3000);
})();
