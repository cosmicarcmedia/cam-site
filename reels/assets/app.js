/* cosmicarcmedia.com/reels: example reels, lightbox, muted loops. No dependencies. */
(function () {
  "use strict";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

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

})();
