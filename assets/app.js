/* ============================================================================
   APP.JS — every behaviour on the site, in one file, in load order.

   Principles:
   - Content is visible without JS. Reveal styles are gated behind `html.js`,
     which is set inline in the document head, so a failed script leaves a
     plain, complete, readable page rather than a blank one.
   - Nothing here assumes a library loaded. Lenis is optional; if the CDN is
     unreachable the page falls back to native scrolling and everything else
     still works.
   - Anything expensive is skipped on coarse pointers, narrow screens, or
     when the visitor has asked for reduced motion.
============================================================================ */
(function () {
  "use strict";

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var narrow = window.innerWidth < 860;

  /* ==========================================================================
     1. SMOOTH SCROLL
     Lenis drives a lerped scroll position. Anchor clicks are routed through it
     so in-page jumps ease rather than snap.
  ========================================================================== */
  var lenis = null;

  function initScroll() {
    if (reduced || !window.Lenis) { wireAnchors(null); return; }
    lenis = new window.Lenis({
      duration: 1.1,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      touchMultiplier: 1.6
    });
    function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);
    wireAnchors(lenis);
  }

  /* A link points at THIS document when its origin, path and query all match
     the current URL: from the homepage, "#work" and "/#work" both do. Two
     behaviours hang off that, which is why it is one shared test rather than
     an href.startsWith("#") check in each place. Such a link is scrolled
     rather than navigated, and the curtain must leave it alone — assigning
     location.href to a same-document URL fires no load and no pageshow, so a
     curtain drawn for one would stay drawn over a page that never reloads. */
  function samePageLink(a) {
    if (!a.getAttribute("href")) return false;
    if (a.target === "_blank" || a.hasAttribute("download")) return false;
    return a.protocol === window.location.protocol &&
           a.host === window.location.host &&
           a.pathname === window.location.pathname &&
           a.search === window.location.search;
  }

  function wireAnchors(l) {
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[href]");
      if (!a || !samePageLink(a)) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      var id = a.hash;
      if (!id || id.length < 2) return;
      var target;
      try { target = document.querySelector(id); } catch (err) { return; }
      if (!target) return;
      e.preventDefault();
      if (l) l.scrollTo(target, { offset: -90 });
      else target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", id);
    });
  }

  /* ==========================================================================
     2. NAV
     Three behaviours: the pill contracts and frosts past a threshold; the
     wordmark drops every non-initial character so "Harsh Rastogi" resolves to
     "H R"; and the pill flips its ink when it is sitting over a light band.
  ========================================================================== */
  function initNav() {
    var nav = document.querySelector(".nav");
    if (!nav) return;

    buildWordmark(nav.querySelector("[data-wordmark]"));
    buildRollLinks(nav);
    wireDrawer(nav);

    var lightZones = [].slice.call(document.querySelectorAll("[data-nav-light]"));
    var ticking = false;

    function update() {
      ticking = false;
      var y = window.scrollY || window.pageYOffset;
      nav.classList.toggle("is-scrolled", y > 40);

      if (lightZones.length) {
        var probe = nav.getBoundingClientRect();
        var mid = probe.top + probe.height / 2;
        var onLight = lightZones.some(function (zone) {
          var r = zone.getBoundingClientRect();
          return r.top <= mid && r.bottom >= mid;
        });
        nav.classList.toggle("is-on-light", onLight);
      }
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
  }

  /* The phone layout folds the menu out of the pill. Kept in JS rather than a
     checkbox hack so the caret can carry real aria-expanded state, and so the
     drawer closes on outside tap, on Escape, and after a link is followed. */
  function wireDrawer(nav) {
    var toggle = nav.querySelector("[data-nav-toggle]");
    if (!toggle) return;

    function setOpen(open) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
    toggle.addEventListener("click", function (e) {
      e.stopPropagation();
      setOpen(!nav.classList.contains("is-open"));
    });
    nav.querySelectorAll(".nav__drawer-links a").forEach(function (a) {
      a.addEventListener("click", function () { setOpen(false); });
    });
    document.addEventListener("click", function (e) {
      if (!nav.contains(e.target)) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setOpen(false);
    });
  }

  /* Wrap each character so the non-initials can collapse to zero width.
     Read from a data attribute rather than mutating text, so the accessible
     name stays "Harsh Rastogi" at every scroll position. */
  function buildWordmark(el) {
    if (!el) return;
    var text = el.getAttribute("data-wordmark");
    var frag = document.createDocumentFragment();
    var atWordStart = true;

    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var span = document.createElement("span");
      span.setAttribute("aria-hidden", "true");
      if (ch === " ") {
        span.className = "nav__ch nav__ch--space";
        span.innerHTML = "&nbsp;";
        atWordStart = true;
      } else if (atWordStart) {
        span.className = "nav__ch";
        span.textContent = ch;
        atWordStart = false;
      } else {
        span.className = "nav__ch nav__ch--drop";
        span.textContent = ch;
      }
      frag.appendChild(span);
    }
    var sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    el.textContent = "";
    el.appendChild(sr);
    el.appendChild(frag);
  }

  /* Duplicate each nav label into a two-row slot so hover rolls it upward. */
  function buildRollLinks(nav) {
    nav.querySelectorAll("[data-roll]").forEach(function (a) {
      var label = a.textContent.trim();
      a.innerHTML =
        '<span class="nav__slot"><span>' + label + "</span><span>" + label + "</span></span>";
    });
  }

  /* ==========================================================================
     3. BUTTONS — the fill blob grows from wherever the pointer entered
  ========================================================================== */
  function initButtons() {
    document.querySelectorAll(".btn").forEach(function (btn) {
      if (btn.querySelector(".btn__blob")) return;
      var inner = btn.innerHTML;
      btn.innerHTML =
        '<span class="btn__blob"></span><span class="btn__content">' + inner + "</span>";
      var blob = btn.querySelector(".btn__blob");

      function place(e) {
        var r = btn.getBoundingClientRect();
        blob.style.left = (e.clientX - r.left) + "px";
        blob.style.top = (e.clientY - r.top) + "px";
      }
      btn.addEventListener("mouseenter", place);
      btn.addEventListener("mouseleave", place);
    });
  }

  /* ==========================================================================
     4. REVEALS
     One observer for everything. Elements carry data-reveal (fade + rise) or
     data-reveal-lines (each line clipped and slid up). Both are no-ops
     without JS because the styles are gated behind html.js.
  ========================================================================== */
  function initReveals() {
    var items = document.querySelectorAll("[data-reveal], [data-reveal-lines]");
    if (!items.length) return;

    document.querySelectorAll("[data-reveal-lines]").forEach(splitLines);

    if (!("IntersectionObserver" in window) || reduced) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("is-in");
        io.unobserve(en.target);
        settleAfter(en.target);
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.08 });

    items.forEach(function (el, i) {
      if (!el.style.getPropertyValue("--reveal-delay")) {
        var stagger = el.getAttribute("data-reveal-stagger");
        if (stagger) el.style.setProperty("--reveal-delay", (parseFloat(stagger) || 0) + "s");
      }
      io.observe(el);
    });
  }

  /* A transform transition keeps the element on its own compositor layer for
     as long as the transition is declared. Once it has played there is
     nothing left to animate, so the styles are dropped and the element folds
     back into the normal paint — one fewer layer per revealed element, which
     adds up on a long page. */
  function settleAfter(el) {
    var done = function () { el.classList.add("is-settled"); };
    el.addEventListener("transitionend", done, { once: true });
    setTimeout(done, 1600);
  }

  /* Wrap each visual line of a heading in a clip so it can slide up.
     Measured from the live layout, so it follows whatever the text wraps to. */
  function splitLines(el) {
    if (el.dataset.split === "done") return;
    var words = el.textContent.trim().split(/\s+/);
    el.textContent = "";

    var probes = words.map(function (w, i) {
      var s = document.createElement("span");
      s.textContent = w;
      s.style.display = "inline-block";
      el.appendChild(s);
      if (i < words.length - 1) el.appendChild(document.createTextNode(" "));
      return s;
    });

    var lines = [], current = null, lastTop = null;
    probes.forEach(function (s) {
      var top = Math.round(s.offsetTop);
      if (lastTop === null || top !== lastTop) { current = []; lines.push(current); lastTop = top; }
      current.push(s.textContent);
    });

    el.textContent = "";
    lines.forEach(function (line, i) {
      var clip = document.createElement("span");
      clip.className = "line-clip";
      var inner = document.createElement("span");
      inner.className = "line-inner";
      inner.textContent = line.join(" ");
      inner.style.setProperty("--line-delay", (i * 0.07) + "s");
      clip.appendChild(inner);
      el.appendChild(clip);
    });
    el.dataset.split = "done";
  }

  /* ==========================================================================
     5. HERO — words rise out of their clips on load
  ========================================================================== */
  function initHero() {
    var hero = document.querySelector("[data-hero]");
    if (!hero) return;
    hero.querySelectorAll(".word-inner").forEach(function (w, i) {
      w.style.setProperty("--word-delay", (0.15 + i * 0.045) + "s");
    });
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { hero.classList.add("is-ready"); });
    });
    // the hero words are transformed too; release their layers once landed
    setTimeout(function () { hero.classList.add("is-settled"); }, 1600);
  }

  /* ==========================================================================
     6. MARQUEE — duplicate the track so the loop has no seam
  ========================================================================== */
  function initMarquee() {
    document.querySelectorAll("[data-marquee]").forEach(function (m) {
      var track = m.querySelector(".marquee__track");
      if (!track || track.dataset.doubled) return;
      /* Duplicate the items inside the one track rather than cloning the
         track. The loop then translates the track by exactly half its own
         width, which lands the second copy where the first began — no seam,
         and no dependence on the content happening to fill the viewport. */
      var items = [].slice.call(track.children);
      items.forEach(function (item) {
        var copy = item.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        track.appendChild(copy);
      });
      track.dataset.doubled = "1";
    });
  }

  /* ==========================================================================
     7. APPROACH STACK — the odometer counts along with the visible card
  ========================================================================== */
  function initStack() {
    var stack = document.querySelector("[data-stack]");
    if (!stack) return;
    var cards = [].slice.call(stack.querySelectorAll(".stack__card"));
    var col = stack.querySelector(".odo__col");
    if (!cards.length || !col) return;

    var ticking = false;
    function update() {
      ticking = false;
      /* The active card is the last one whose top edge has crossed a little
         past the middle of the viewport — by then it is the card the reader
         is actually looking at, even though the one beneath is still pinned. */
      // panels pin just above mid-screen, so that is where the count turns over
      var anchor = window.innerHeight * 0.34;
      var active = 0;
      cards.forEach(function (card, i) {
        if (card.getBoundingClientRect().top <= anchor) active = i;
      });
      /* The clip is one step tall, so the column moves by whole steps. The
         panels themselves need no transform: each one's background is the
         page colour, so sliding up wipes the one before it. */
      col.style.transform = "translateY(calc(" + (-active) + " * var(--space-7)))";
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ==========================================================================
     8. CURSOR PILL — follows the pointer while it is over a work card
  ========================================================================== */
  function initCursor() {
    if (coarse || reduced) return;
    var targets = document.querySelectorAll("[data-cursor]");
    if (!targets.length) return;

    var pill = document.createElement("div");
    pill.className = "cursor-pill";
    pill.setAttribute("aria-hidden", "true");
    document.body.appendChild(pill);

    var tx = 0, ty = 0, cx = 0, cy = 0, active = false, raf = null;

    function loop() {
      cx += (tx - cx) * 0.18;
      cy += (ty - cy) * 0.18;
      pill.style.transform =
        "translate(" + cx + "px," + cy + "px) translate(-50%,-50%) scale(" + (active ? 1 : 0.6) + ")";
      raf = active || Math.abs(tx - cx) > 0.5 ? requestAnimationFrame(loop) : null;
    }

    document.addEventListener("mousemove", function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!raf) { cx = tx; cy = ty; raf = requestAnimationFrame(loop); }
    }, { passive: true });

    targets.forEach(function (t) {
      t.addEventListener("mouseenter", function () {
        pill.textContent = t.getAttribute("data-cursor") || "View";
        active = true;
        pill.classList.add("is-visible");
        if (!raf) raf = requestAnimationFrame(loop);
      });
      t.addEventListener("mouseleave", function () {
        active = false;
        pill.classList.remove("is-visible");
      });
    });
  }

  /* ==========================================================================
     9. GRAIN
     One noise tile, repeated at 1:1 so the texture stays pixel-sized on any
     screen. Two earlier versions were worse: stretching a single canvas over
     the viewport scaled the texels into visible blocks, and swapping data
     URLs on an interval repainted a full-viewport layer several times a
     second. This generates the tile once and lets a stepped CSS animation
     shift its background-position, which the compositor handles on its own.
  ========================================================================== */
  function initGrain() {
    if (reduced) return;
    var host = document.querySelector("[data-grain]");
    if (!host) return;

    var TILE = 128, ALPHA = 20;
    var work = document.createElement("canvas");
    work.width = work.height = TILE;
    var ctx = work.getContext("2d");
    var img = ctx.createImageData(TILE, TILE);
    var d = img.data;

    for (var i = 0; i < d.length; i += 4) {
      var v = (Math.random() * 255) | 0;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = ALPHA;
    }
    ctx.putImageData(img, 0, 0);

    host.style.backgroundImage = "url(" + work.toDataURL("image/png") + ")";
    host.style.backgroundRepeat = "repeat";
    host.style.backgroundSize = TILE + "px " + TILE + "px";
    host.classList.add("is-animated");
  }

  /* ==========================================================================
     10. INTRO — the name, then the panel lifts away

     Shown on the first page of a visit only. Moving between pages after that
     is the curtain's job; replaying the intro on every click would be a toll
     booth rather than an entrance. The panel is in the markup but hidden
     until html.js is set, so it can never strand a visitor behind it.
  ========================================================================== */
  function initIntro() {
    var intro = document.getElementById("intro");
    if (!intro) return;

    var SEEN = "hr:intro-seen";
    var seen = false;
    try { seen = sessionStorage.getItem(SEEN) === "1"; } catch (e) { /* private mode */ }

    if (seen || reduced) {
      intro.classList.add("is-done");
      return;
    }

    // hold the page still underneath so the reveal is of a page at the top
    if (lenis) lenis.stop();
    document.documentElement.style.overflow = "hidden";

    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      try { sessionStorage.setItem(SEEN, "1"); } catch (e) {}
      document.documentElement.style.overflow = "";
      if (lenis) lenis.start();
      intro.classList.add("is-leaving");
      setTimeout(function () { intro.classList.add("is-done"); }, 650);
    }

    // a short beat for the name, and don't lift before the fonts have settled
    // or the reveal lands on a page that is still reflowing. Kept brief: until
    // the panel is gone nobody can read anything.
    var hold = new Promise(function (r) { setTimeout(r, 250); });
    var fonts = document.fonts && document.fonts.ready
      ? document.fonts.ready
      : Promise.resolve();

    Promise.all([hold, fonts]).then(finish);
    setTimeout(finish, 1200); // never trap the page on a slow font
  }

  /* ==========================================================================
     11. PAGE CURTAIN — a panel wipes up over the old page, down off the new
  ========================================================================== */
  function initCurtain() {
    var curtain = document.querySelector("[data-curtain]");
    if (!curtain || reduced) return;

    document.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (!a) return;
      var href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      if (a.hostname && a.hostname !== window.location.hostname) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (samePageLink(a)) return; // scrolls or does nothing; never loads

      e.preventDefault();
      curtain.classList.add("is-entering");
      setTimeout(function () { window.location.href = href; }, 520);
      // A drawn curtain is only ever meant to be torn down by the next
      // document loading. If that load does not arrive — blocked, refused,
      // or a URL that turns out not to navigate — showing the page again
      // beats leaving a panel over it, so give up after a slow-load margin.
      setTimeout(function () { curtain.classList.remove("is-entering"); }, 2500);
    });

    // coming back via the bfcache should not leave the curtain drawn
    window.addEventListener("pageshow", function (ev) {
      if (ev.persisted) curtain.className = "curtain";
    });
  }

  /* ==========================================================================
     12. CARD VIDEO — a preview that costs nothing until it is nearly seen

     The markup holds the sources behind preload="none" and a poster cut from
     the clip's own first frame, so the tile is complete and the page is not
     several megabytes heavier before anyone has scrolled to it. Playback is
     tied to visibility in both directions: a card that has gone by stops
     decoding rather than running on under the fold.
  ========================================================================== */
  function initCardVideos() {
    var vids = [].slice.call(document.querySelectorAll("[data-card-video]"));
    if (!vids.length) return;

    /* Each card carries two cuts of its recording. The 16:9 one fills the
       card on every screen down to the phone breakpoint, where the card turns
       4:3; there it gets a separate 4:3 recording rather than a crop, so the
       picture is composed for the shape it is shown in. Inside the 16:9 cut,
       a card a screen can resolve at 1280 pixels gets the 1280 file: a phone
       or a narrow window spends a fraction of the bytes for the same picture.

       Choosing is free before playback: preload="none" means resource
       selection has run but nothing has been fetched, so load() re-points the
       element without discarding a download.

       The shape comes from the same media query that makes the card 4:3, not
       from measuring it: Safari can run this before the stylesheet applies,
       when the video still sits at its intrinsic 2560x1440 and every card
       measures 16:9. The width is capped at the viewport for the same reason,
       and the choice is made again just before the first play, by which point
       layout is final. */
    var phone = window.matchMedia("(max-width: 560px)");
    function variant(v) {
      if (phone.matches && v.getAttribute("data-src-compact")) return "compact";
      var dpr = window.devicePixelRatio || 1;
      var w = Math.min(v.getBoundingClientRect().width || window.innerWidth, window.innerWidth);
      return w * dpr > 1400 ? "wide" : "narrow";
    }

    function apply(v, which) {
      if (v._variant === which) return false;
      var webm = v.querySelector('source[type*="webm"]');
      var mp4 = v.querySelector('source[type*="mp4"]');
      if (!v._wide) v._wide = { webm: webm && webm.getAttribute("src"), mp4: mp4 && mp4.getAttribute("src"), poster: v.getAttribute("poster") };
      var w = v._wide;
      var pick = which === "compact"
        ? { webm: v.getAttribute("data-src-compact"), mp4: v.getAttribute("data-src-compact-mp4") || w.mp4, poster: v.getAttribute("data-poster-compact") || w.poster }
        : { webm: which === "narrow" ? (v.getAttribute("data-src-narrow") || w.webm) : w.webm, mp4: w.mp4, poster: w.poster };
      var first = !v._variant;
      v._variant = which;
      // the first choice for a full-width 16:9 card is what the markup holds
      if (first && which === "wide") return false;
      if (pick.poster) v.setAttribute("poster", pick.poster);
      if (webm && pick.webm) webm.src = pick.webm;
      if (mp4 && pick.mp4) mp4.src = pick.mp4;
      return true;
    }

    // the poster is a real frame, so holding it is a complete picture rather
    // than a gap, which is exactly what reduced motion should get. It still
    // needs the frame composed for the card's shape.
    if (reduced) {
      vids.forEach(function (v) { if (apply(v, variant(v))) v.load(); });
      return;
    }

    function start(v) {
      // nothing has been fetched yet, so a late correction costs nothing
      if (!v._started) { v._started = true; if (apply(v, variant(v))) v.load(); }
      if (v.getAttribute("preload") === "none") v.preload = "auto";
      // play() also triggers the fetch; calling load() first would abort it
      var p = v.play();
      // autoplay can still be refused (a data saver, a per-site setting).
      // Nothing to recover: the poster is already the right picture.
      if (p && p.catch) p.catch(function () {});
    }

    vids.forEach(function (v) { if (apply(v, variant(v))) v.load(); });

    /* A rotated phone or a resized window can carry a card across the
       breakpoint after it has started. Re-pick only when the shape changes;
       a size change inside one shape is not worth a second download. */
    function reshape() {
      vids.forEach(function (v) {
        var next = variant(v);
        var shape = function (x) { return x === "compact" ? "compact" : "wide"; };
        if (shape(next) === shape(v._variant)) return;
        var playing = !v.paused;
        if (apply(v, next)) { v.load(); if (playing) start(v); }
      });
    }
    if (phone.addEventListener) phone.addEventListener("change", reshape);
    else if (phone.addListener) phone.addListener(reshape);

    if (!("IntersectionObserver" in window)) {
      vids.forEach(start);
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) start(v);
        else if (!v.paused) v.pause();
      });
    // No look-ahead margin: on a phone the first card sits just under the
    // fold, and a 300px margin started its 3 MB film during page load, before
    // anyone had scrolled. The poster is the film's first frame, so waiting
    // until a fifth of the card is on screen shows nothing different.
    }, { rootMargin: "0px", threshold: 0.2 });

    vids.forEach(function (v) { io.observe(v); });
  }


  /* ==========================================================================
     13. EMAIL — a mailto link that never does nothing

     A mailto: link only asks the operating system for its mail app. Anyone
     who reads mail in a browser tab (most people) has none set up, and the
     click silently goes nowhere. So every email link also copies the address
     and says so in a toast. The link itself is left alone: where a mail app
     does exist it still opens, with the address already filled in.
  ========================================================================== */
  function initEmail() {
    var toast = null, hideTimer = 0;

    function show(label, address) {
      if (!toast) {
        toast = document.createElement("div");
        toast.className = "email-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        toast.innerHTML = '<span class="email-toast__label"></span><span class="email-toast__address"></span>';
        document.body.appendChild(toast);
        void toast.offsetWidth; // let the first show transition in
      }
      toast.querySelector(".email-toast__label").textContent = label;
      toast.querySelector(".email-toast__address").textContent = address;
      toast.classList.add("is-visible");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(function () { toast.classList.remove("is-visible"); }, 3200);
    }

    // the async clipboard API first; if it is missing or refused, the older
    // select-and-copy route, which some browsers still allow on a click
    function copy(text) {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
      }
      return legacyCopy(text);
    }

    function legacyCopy(text) {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (err) {}
        document.body.removeChild(ta);
        ok ? resolve() : reject();
      });
    }

    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href^="mailto:"]');
      if (!a || e.button !== 0) return;
      var address = decodeURIComponent(a.getAttribute("href").slice(7).split("?")[0]);
      copy(address).then(
        function () { show("Email copied", address); },
        function () { show("Email me at", address); }
      );
    });
  }


  /* ==========================================================================
     14. PROJECT FILTERS — narrow the films, apps and index by topic

     The buttons and every card's data-topics are written by the build. The
     choice is kept in the address (?topic=ml), so a filtered list can be
     shared, and coming back from a project page finds it still filtered.
  ========================================================================== */
  function initWorkFilters() {
    var bar = document.querySelector("[data-work-filters]");
    if (!bar) return;
    var buttons = [].slice.call(bar.querySelectorAll("[data-topic]"));
    var items = [].slice.call(document.querySelectorAll("#work [data-topics], #apps [data-topics], #index [data-topics]"));
    var list = document.querySelector("#work .work__list");
    var groups = [document.getElementById("apps"), document.getElementById("index")];
    var status = document.querySelector("[data-work-status]");
    var labels = {};
    buttons.forEach(function (b) { labels[b.getAttribute("data-topic")] = b.firstChild.textContent; });

    function apply(topic, animate) {
      if (!(topic in labels)) topic = "";
      var shown = 0;
      items.forEach(function (el) {
        var match = !topic || el.getAttribute("data-topics").split(" ").indexOf(topic) > -1;
        var was = !el.hidden;
        el.hidden = !match;
        if (match) shown++;
        el.classList.remove("is-filtered-in");
        if (match && animate && !was) { void el.offsetWidth; el.classList.add("is-filtered-in"); }
      });
      // a group with nothing left in it goes too, heading and all
      if (list) list.hidden = !list.querySelector("[data-topics]:not([hidden])");
      groups.forEach(function (g) { if (g) g.hidden = !g.querySelector("[data-topics]:not([hidden])"); });
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-topic") === topic)); });
      if (status) status.textContent = topic ? shown + " of " + items.length + " projects: " + labels[topic] : "All " + items.length + " projects";
      return topic;
    }

    function current() {
      try { return new URLSearchParams(window.location.search).get("topic") || ""; } catch (e) { return ""; }
    }

    var topic = apply(current(), false);
    // arriving at /#gradaroo with a filter that hides it would land nowhere
    var hash = window.location.hash;
    if (topic && hash.length > 1) {
      var target = null;
      try { target = document.querySelector(hash); } catch (e) {}
      if (target && target.closest("[hidden]")) topic = apply("", false);
    }

    bar.hidden = false;
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-topic]");
      if (!b) return;
      var t = apply(b.getAttribute("data-topic"), true);
      try {
        var url = new URL(window.location.href);
        if (t) url.searchParams.set("topic", t); else url.searchParams.delete("topic");
        url.hash = "";
        history.replaceState(history.state, "", url.pathname + url.search);
      } catch (err) {}
      if (lenis && lenis.resize) lenis.resize();
    });
  }

  /* ==========================================================================
     BOOT
  ========================================================================== */
  function boot() {
    // tells the head's safety timer that the scripts are alive
    document.documentElement.setAttribute("data-booted", "");
    initScroll();
    initNav();
    initButtons();
    initHero();
    initMarquee();
    initStack();
    initCursor();
    initGrain();
    initIntro();
    initCurtain();
    initCardVideos();
    initEmail();
    initWorkFilters();
    // reveals run last so any markup the other modules injected is observed
    initReveals();
    honourInboundHash();
  }

  /* ==========================================================================
     INBOUND #HASH

     Arriving at /#approach from another page has to be finished by hand. The
     browser makes its jump the moment the document parses, which is before
     Lenis adopts the scroll position and before the fonts and the hero have
     settled the layout — so the offset it jumped to is the wrong one, and
     Lenis then starts from zero anyway. Re-applying it once things have
     stopped moving is what makes the same URL land in the same place whether
     it was typed, followed from the nav, or restored from history.
  ========================================================================== */
  function honourInboundHash() {
    var hash = window.location.hash;
    if (!hash || hash.length < 2) return;
    var target;
    try { target = document.querySelector(hash); } catch (e) { return; }
    if (!target) return;

    var landed = null;
    function here() { return lenis ? lenis.scroll : window.scrollY; }
    function jump() {
      if (lenis) lenis.scrollTo(target, { offset: -90, immediate: true });
      else target.scrollIntoView({ block: "start" });
      landed = here();
    }
    // a correction must never yank the page from under someone who has
    // already started scrolling from where the first jump left them
    function untouched() { return landed === null || Math.abs(here() - landed) < 4; }

    /* The frame after layout is the right moment to measure, but rAF does
       not fire in a background tab — open the link in one and the jump would
       wait for the tab to be looked at. A timer backs it up; whichever
       arrives first does the work and the other becomes a no-op. */
    function settleThenJump() {
      var done = false;
      function once() { if (done) return; done = true; jump(); }
      requestAnimationFrame(function () { requestAnimationFrame(once); });
      setTimeout(once, 200);
    }

    // the intro holds the page at the top while it plays, so a jump made
    // underneath it would be undone; wait it out when it is on screen
    var intro = document.getElementById("intro");
    var waiting = intro && !intro.classList.contains("is-done");

    var fonts = document.fonts && document.fonts.ready
      ? document.fonts.ready
      : Promise.resolve();

    /* Jump straight away, then once more when the web fonts have arrived,
       since their arrival can move the target. Waiting for the fonts alone
       left a slow connection looking at the top of the page for seconds
       (coming back from a project page, say) before it suddenly moved. */
    if (!waiting) settleThenJump();
    fonts.then(function () { if (!waiting && untouched()) settleThenJump(); });

    if (waiting) {
      // the panel adds is-done when it has finished lifting away
      var seen = new MutationObserver(function () {
        if (!intro.classList.contains("is-done")) return;
        seen.disconnect();
        settleThenJump();
      });
      seen.observe(intro, { attributes: true, attributeFilter: ["class"] });
      setTimeout(function () { seen.disconnect(); settleThenJump(); }, 4000);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.Site = {
    get lenis() { return lenis; },
    refreshReveals: initReveals,
    refreshButtons: initButtons,
    refreshCursor: initCursor
  };
})();
