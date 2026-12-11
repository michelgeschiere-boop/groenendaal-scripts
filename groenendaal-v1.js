/*!
 * Landgoed Groenendaal — site script v1
 * Webflow site · GSAP 3.15 + ScrollTrigger + Lenis 1.3 (loaded with `defer` before this file)
 * All behaviour is driven by data- attributes; see README.md for the full list.
 */
(function () {
  'use strict';

  var NS = '[groenendaal]';
  var html = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lenis = null;
  var introUntil = 0; // performance.now() timestamp until which first-screen animations wait (home intro)
  function introWait(extra) { return Math.max(0, (introUntil - performance.now()) / 1000) + (extra || 0); }

  function safe(name, fn) {
    try { fn(); } catch (err) { console.warn(NS, name + ' failed:', err); }
  }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function num(v, fallback) { var n = parseFloat(v); return isNaN(n) ? fallback : n; }
  function hasGsap() { return typeof window.gsap !== 'undefined'; }
  function isDesigner() { return html.classList.contains('wf-design-mode') || !!document.querySelector('.w-editor'); }

  /* ------------------------------------------------------------------ *
   * Layout options: remove layouts a component variant has hidden,
   * so no double sliders / reveals / listeners are initialised.
   * ------------------------------------------------------------------ */
  function layoutOptions() {
    $$('[data-layout-option]').forEach(function (el) {
      if (getComputedStyle(el).display === 'none') el.remove();
    });
  }

  /* ------------------------------------------------------------------ *
   * Lenis smooth scroll, synced with ScrollTrigger
   * ------------------------------------------------------------------ */
  function smoothScroll() {
    if (reduceMotion || typeof window.Lenis === 'undefined' || !hasGsap()) return;
    lenis = new window.Lenis({ lerp: 0.11, wheelMultiplier: 1, autoRaf: false });
    window.lenis = lenis;
    if (window.ScrollTrigger) lenis.on('scroll', window.ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);

    // In-page anchors through Lenis (offset for the fixed header)
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -headerOffset() });
      history.replaceState(null, '', id);
    });
  }
  function headerOffset() {
    var nav = document.querySelector('[data-nav]');
    return nav ? nav.offsetHeight + 16 : 0;
  }
  function stopScroll() { if (lenis) lenis.stop(); else document.body.style.overflow = 'hidden'; }
  function startScroll() { if (lenis) lenis.start(); else document.body.style.overflow = ''; }

  /* ------------------------------------------------------------------ *
   * Reveal on scroll (Osmo "Elements Reveal on Scroll" pattern)
   * data-reveal-group           container; direct children stagger in
   * data-reveal-group-nested    child container whose own children stagger
   * data-stagger="100"  data-distance="2em"  data-start="top 82%"  data-ignore
   * ------------------------------------------------------------------ */
  function revealChildren(el) {
    var out = [];
    Array.prototype.forEach.call(el.children, function (child) {
      if (child.hasAttribute('data-ignore')) return;
      // Webflow component slots render as display:contents wrappers: pierce them
      if (getComputedStyle(child).display === 'contents') { out = out.concat(revealChildren(child)); return; }
      out.push(child);
    });
    return out;
  }
  function reveal() {
    var groups = $$('[data-reveal-group]');
    if (!groups.length || reduceMotion || !hasGsap() || !window.ScrollTrigger) { html.classList.remove('lg-reveal'); return; }
    gsap.registerPlugin(ScrollTrigger);

    // headings get their own line reveal (splitHeadings): leave them out here,
    // and reveal their siblings one by one instead of the wrapper as a whole
    function collect(child, items) {
      if (child.hasAttribute('data-split-done')) return;
      if (child.hasAttribute('data-reveal-group-nested') || child.querySelector('[data-split-done]')) {
        revealChildren(child).forEach(function (c) { collect(c, items); });
        return;
      }
      items.push(child);
    }

    groups.forEach(function (group) {
      var stagger = num(group.getAttribute('data-stagger'), 130) / 1000;
      var distance = group.getAttribute('data-distance') || '2em';
      var start = group.getAttribute('data-start') || 'top 82%';
      var items = [];
      revealChildren(group).forEach(function (child) { collect(child, items); });
      if (!items.length) return;
      // items that follow a line-revealed heading wait for its lines (label → title → buttons)
      var heads = $$('[data-split-done]', group);
      var offsets = items.map(function (item) {
        return heads.some(function (h) { return h.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING; }) ? 0.35 : 0;
      });
      var staggerFn = function (i) { return i * stagger + offsets[i]; };
      gsap.set(items, { autoAlpha: 0, y: distance });
      ScrollTrigger.create({
        trigger: group,
        start: start,
        once: true,
        onEnter: function () {
          gsap.to(items, { autoAlpha: 1, y: 0, duration: 1.4, ease: 'expo.out', stagger: staggerFn, delay: introWait(), clearProps: 'transform,opacity,visibility' });
        }
      });
    });
    html.classList.remove('lg-reveal');
  }

  /* ------------------------------------------------------------------ *
   * Headings: masked line reveal (Osmo "Masked Text Reveal", GSAP SplitText)
   * Automatic for every h1 / h2 plus .seasons_panel-title and .tile_title
   * (not in the header or menu). Add data-split="heading" to include another
   * element, data-split="false" to skip one. data-split-reveal="lines|words|chars".
   * ------------------------------------------------------------------ */
  var SPLIT_SELECTOR = '[data-split="heading"], h1, h2, .seasons_panel-title, .tile_title';
  var splitConfig = {
    lines: { duration: 1.2, stagger: 0.12 },
    words: { duration: 1, stagger: 0.06 },
    chars: { duration: 0.6, stagger: 0.015 }
  };
  function splitHeadings() {
    if (reduceMotion || !hasGsap() || !window.ScrollTrigger || typeof window.SplitText === 'undefined') return;
    gsap.registerPlugin(SplitText, ScrollTrigger);
    $$(SPLIT_SELECTOR).forEach(function (heading) {
      if (heading.getAttribute('data-split') === 'false' || heading.closest('[data-nav], [data-menu]')) return;
      if (!heading.textContent.trim()) return;
      var type = heading.getAttribute('data-split-reveal') || 'lines';
      if (!splitConfig[type]) type = 'lines';
      var types = type === 'lines' ? 'lines' : type === 'words' ? 'lines, words' : 'lines, words, chars';
      var config = splitConfig[type];
      heading.setAttribute('data-split-done', '');
      SplitText.create(heading, {
        type: types,
        mask: 'lines',
        autoSplit: true,
        linesClass: 'lg-line',
        wordsClass: 'lg-word',
        charsClass: 'lg-char',
        onSplit: function (instance) {
          gsap.set(heading, { autoAlpha: 1 });
          // an inline italic part that wraps onto a new line must not keep its left margin there
          $$('.lg-line', heading).forEach(function (line) {
            var first = $$(':scope > *', line).filter(function (c) { return c.textContent.trim(); })[0];
            if (first && first.classList.contains('title_italic-inline')) first.style.marginLeft = '0';
          });
          var vars = {
            yPercent: 110,
            duration: config.duration,
            stagger: config.stagger,
            ease: 'expo.out'
          };
          // already in (or above) the viewport: play right away; otherwise on scroll
          if (heading.getBoundingClientRect().top < window.innerHeight * 0.85) vars.delay = introWait(heading.closest('.hero_component') ? 0.2 : 0.1);
          else vars.scrollTrigger = { trigger: heading, start: 'top 85%', once: true };
          return gsap.from(instance[type], vars);
        }
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Navigation: scrolled state + full-screen menu with hover visuals
   * [data-nav]                    header (gets data-nav-scrolled="true|false")
   * [data-menu-toggle]            open/close buttons (both burger and "Sluiten")
   * [data-menu]                   overlay (data-menu-state="open|closed")
   * [data-menu-link="bruiloft"]   menu item; hover/focus shows [data-menu-visual="bruiloft"]
   * ------------------------------------------------------------------ */
  function navigation() {
    var nav = document.querySelector('[data-nav]');
    if (nav) {
      var setScrolled = function () { nav.setAttribute('data-nav-scrolled', window.scrollY > 40 ? 'true' : 'false'); };
      setScrolled();
      window.addEventListener('scroll', setScrolled, { passive: true });
    }

    var menu = document.querySelector('[data-menu]');
    var toggles = $$('[data-menu-toggle]');
    if (!menu || !toggles.length) return;
    var lastFocus = null;
    var tl = null;
    menu.setAttribute('data-menu-state', 'closed');
    menu.setAttribute('aria-hidden', 'true');
    // the toggle stays in the header: its label swaps "Menu" ↔ "Sluiten", the icon morphs to a cross (CSS)
    var labels = toggles.map(function (t) {
      t.setAttribute('aria-expanded', 'false');
      var el = t.querySelector('[data-menu-toggle-text]') || $$(':scope > div', t).filter(function (d) { return !d.querySelector('svg'); }).pop();
      return el ? { el: el, closed: el.textContent.trim(), open: t.getAttribute('data-menu-close-text') || 'Sluiten' } : null;
    });
    function setLabels(open) {
      labels.forEach(function (l) { if (l) l.el.textContent = open ? l.open : l.closed; });
    }

    document.addEventListener('lg:menu-close', function () { if (menu.getAttribute('data-menu-state') === 'open') setOpen(false); });
    function setOpen(open) {
      menu.setAttribute('data-menu-state', open ? 'open' : 'closed');
      menu.setAttribute('aria-hidden', open ? 'false' : 'true');
      html.classList.toggle('lg-menu-open', open);
      toggles.forEach(function (t) {
        t.setAttribute('aria-expanded', open ? 'true' : 'false');
        t.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
      });
      setLabels(open);
      var animate = hasGsap() && !reduceMotion;
      if (tl) tl.kill();
      var links = $$('[data-menu-link]', menu);
      var visual = menu.querySelector('.menu_visuals');
      var rest = $$('.menu_small, .menu_mobile-cta, .menu_bottom', menu);
      if (open) {
        lastFocus = document.activeElement;
        stopScroll();
        if (animate) {
          // the panel unrolls from under the header, then the links rise in one by one
          tl = gsap.timeline({ defaults: { ease: 'expo.inOut' } });
          tl.set(menu, { autoAlpha: 1 })
            .fromTo(menu, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1 }, 0)
            .fromTo(links, { y: '0.5em', autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.1, ease: 'expo.out', stagger: 0.06 }, 0.4);
          // photo opens together with the panel: a short clip + fade, the image settles from a light zoom
          if (visual) tl.fromTo(visual, { clipPath: 'inset(14% 0% 0% 0%)', autoAlpha: 0 }, { clipPath: 'inset(0% 0% 0% 0%)', autoAlpha: 1, duration: 1, ease: 'expo.out' }, 0.18)
            .fromTo(visual.querySelectorAll('img'), { scale: 1.08 }, { scale: 1, duration: 1.4, ease: 'expo.out' }, 0.18);
          if (rest.length) tl.fromTo(rest, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8, ease: 'power2.out', stagger: 0.08 }, 0.8);
          tl.add(function () { gsap.set(menu, { clearProps: 'clipPath' }); });
        }
        var first = menu.querySelector('[data-menu-link]') || menu.querySelector('a, button');
        if (first) first.focus({ preventScroll: true });
      } else {
        startScroll();
        if (animate) {
          tl = gsap.timeline();
          tl.to(links.concat(rest), { autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, 0)
            .fromTo(menu, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.8, ease: 'expo.inOut' }, 0.1)
            .add(function () { gsap.set(menu, { clearProps: 'opacity,visibility,clipPath' }); gsap.set(links.concat(rest), { clearProps: 'opacity,visibility,transform' }); });
        }
        if (lastFocus) lastFocus.focus({ preventScroll: true });
      }
    }
    toggles.forEach(function (t) {
      t.addEventListener('click', function (e) {
        e.preventDefault();
        setOpen(menu.getAttribute('data-menu-state') !== 'open');
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.getAttribute('data-menu-state') === 'open') setOpen(false);
    });
    // close when a link inside the menu navigates within the page
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { if (a.getAttribute('href').charAt(0) === '#') setOpen(false); }); });

    // hover visuals
    var visuals = $$('[data-menu-visual]', menu);
    if (!visuals.length) return;
    // CMS lists: empty keys fall back to the item index (links and visuals share filter + sort)
    $$('[data-menu-link]', menu).forEach(function (l, i) { if (!l.getAttribute('data-menu-link')) l.setAttribute('data-menu-link', String(i)); });
    visuals.forEach(function (v, i) { if (!v.getAttribute('data-menu-visual')) v.setAttribute('data-menu-visual', String(i)); });
    function show(key) {
      var found = false;
      visuals.forEach(function (v) {
        var on = v.getAttribute('data-menu-visual') === key;
        v.classList.toggle('is-active', on);
        if (on) found = true;
      });
      $$('[data-menu-link]', menu).forEach(function (l) { l.classList.toggle('is-active', l.getAttribute('data-menu-link') === key); });
      return found;
    }
    var current = $$('[data-menu-link]', menu).filter(function (l) { return l.getAttribute('href') === location.pathname; })[0];
    show(current ? current.getAttribute('data-menu-link') : visuals[0].getAttribute('data-menu-visual'));
    $$('[data-menu-link]', menu).forEach(function (l) {
      var key = l.getAttribute('data-menu-link');
      l.addEventListener('mouseenter', function () { show(key); });
      l.addEventListener('focus', function () { show(key); });
    });
  }

  /* ------------------------------------------------------------------ *
   * Seasons block (home): auto-select the current season
   * [data-seasons]                section; gets data-season="spring|summer|autumn|winter"
   * [data-season-tab="summer"]    tab button   [data-season-panel="summer"] panel
   * [data-season-now]             label, filled with "Nu: <tab label>" (keeps the prefix text before ':')
   * ------------------------------------------------------------------ */
  function currentSeason(d) {
    var m = (d || new Date()).getMonth(); // meteorological seasons
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    if (m >= 8 && m <= 10) return 'autumn';
    return 'winter';
  }
  function seasons() {
    $$('[data-seasons]').forEach(function (section) {
      var tabs = $$('[data-season-tab]', section);
      var panels = $$('[data-season-panel]', section);
      if (!tabs.length) return;
      var now = section.getAttribute('data-season-force') || currentSeason();
      section.setAttribute('data-season', now);
      var nowLabel = section.querySelector('[data-season-now]');
      var nowTab = tabs.filter(function (t) { return t.getAttribute('data-season-tab') === now; })[0];
      if (nowLabel && nowTab) {
        var prefix = (nowLabel.textContent.split(':')[0] || 'Nu').trim();
        nowLabel.textContent = prefix + ': ' + nowTab.textContent.trim().toLowerCase();
      }
      function select(key, animate) {
        tabs.forEach(function (t) {
          var on = t.getAttribute('data-season-tab') === key;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.setAttribute('tabindex', on ? '0' : '-1');
        });
        panels.forEach(function (p) {
          var on = p.getAttribute('data-season-panel') === key;
          p.hidden = !on;
          if (on && animate && hasGsap() && !reduceMotion) {
            gsap.fromTo(p, { autoAlpha: 0, y: '0.75em' }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expo.out' });
            var lines = p.querySelectorAll('.lg-line');
            if (lines.length) gsap.fromTo(lines, { yPercent: 110 }, { yPercent: 0, duration: 1.1, stagger: 0.1, ease: 'expo.out', delay: 0.05 });
          }
        });
        // the shown panel's photo parallax needs fresh positions
        if (animate && window.ScrollTrigger) ScrollTrigger.refresh();
      }
      tabs.forEach(function (t, i) {
        t.setAttribute('role', 'tab');
        t.addEventListener('click', function (e) { e.preventDefault(); select(t.getAttribute('data-season-tab'), true); });
        t.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          var dir = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
          var next = tabs[(i + dir + tabs.length) % tabs.length];
          next.focus(); select(next.getAttribute('data-season-tab'), true);
        });
      });
      select(nowTab ? now : tabs[0].getAttribute('data-season-tab'), false);
    });
  }

  /* ------------------------------------------------------------------ *
   * Horizontal card slider (home "Gelegenheden")
   * [data-slider] > [data-slider-track] (overflow-x scroll + snap in CSS)
   * [data-slider-prev] / [data-slider-next]  — greyed out at start/end
   * Desktop (≥992px): the section pins and scrolling down moves the cards to the
   * right first (Osmo "Horizontal Scrolling Sections" pattern). The arrows then
   * scroll the page to the matching position, so both stay in sync.
   * Opt out per section with data-slider-pin="false".
   * ------------------------------------------------------------------ */
  function sliders() {
    $$('[data-slider]').forEach(function (slider) {
      var track = slider.querySelector('[data-slider-track]');
      if (!track) return;
      var prev = slider.querySelector('[data-slider-prev]');
      var next = slider.querySelector('[data-slider-next]');
      var pin = null;
      function maxLeft() { return Math.max(0, track.scrollWidth - track.clientWidth); }
      function step() {
        var item = track.firstElementChild;
        while (item && getComputedStyle(item).display === 'contents') item = item.firstElementChild;
        var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        return item ? item.getBoundingClientRect().width + gap : track.clientWidth * 0.8;
      }
      function update() {
        var max = maxLeft() - 2;
        [[prev, track.scrollLeft <= 2], [next, track.scrollLeft >= max]].forEach(function (p) {
          if (!p[0]) return;
          p[0].classList.toggle('is-disabled', p[1]);
          p[0].setAttribute('aria-disabled', p[1] ? 'true' : 'false');
        });
      }
      function go(dir) {
        var target = Math.min(maxLeft(), Math.max(0, track.scrollLeft + dir * step()));
        if (pin && maxLeft() > 0) {
          // pinned: move the page; onUpdate moves the cards
          var y = pin.start + (target / maxLeft()) * (pin.end - pin.start);
          if (lenis) lenis.scrollTo(y, { duration: 1.2 });
          else window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
          return;
        }
        track.scrollTo({ left: target, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      if (prev) prev.addEventListener('click', function (e) { e.preventDefault(); go(-1); });
      if (next) next.addEventListener('click', function (e) { e.preventDefault(); go(1); });
      track.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      update();

      if (hasGsap() && window.ScrollTrigger && !reduceMotion && slider.getAttribute('data-slider-pin') !== 'false') {
        gsap.matchMedia().add('(min-width: 992px)', function () {
          if (maxLeft() < 10) return;
          track.classList.add('is-pinned');
          // place the visible block (heading → bottom of the cards) just under the header (30/70 split of the free space),
          // bottom of the screen, so the links under the cards never touch the bottom edge
          var head = slider.querySelector('h2, h3') || track;
          var blockTop = function () {
            var navEl = document.querySelector('[data-nav]');
            var navH = navEl ? Math.min(navEl.offsetHeight, 96) : 80;
            var blockH = track.getBoundingClientRect().bottom - head.getBoundingClientRect().top;
            var room = window.innerHeight - navH;
            return Math.round(navH + Math.max(20, (room - blockH) * 0.3));
          };
          pin = ScrollTrigger.create({
            trigger: head,
            start: function () { return 'top ' + blockTop() + 'px'; },
            end: function () { return '+=' + maxLeft(); },
            pin: slider,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: function (self) { track.scrollLeft = self.progress * maxLeft(); }
          });
          return function () { track.classList.remove('is-pinned'); if (pin) pin.kill(); pin = null; };
        });
      }

      // mouse drag (touch uses native scrolling); off while the section is pinned
      var down = false, startX = 0, startLeft = 0, moved = false;
      track.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || pin) return;
        down = true; moved = false; startX = e.clientX; startLeft = track.scrollLeft;
        track.classList.add('is-dragging');
      });
      window.addEventListener('pointermove', function (e) {
        if (!down) return;
        var dx = e.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        track.scrollLeft = startLeft - dx;
      });
      window.addEventListener('pointerup', function () { if (!down) return; down = false; track.classList.remove('is-dragging'); });
      track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
      track.addEventListener('dragstart', function (e) { e.preventDefault(); });
    });
  }

  /* ------------------------------------------------------------------ *
   * Accordion (FAQ) — one open at a time unless data-accordion-multiple="true"
   * [data-accordion] > [data-accordion-item] > [data-accordion-toggle] + [data-accordion-content]
   * data-accordion-open on an item = open on load. Content stays visible in the Designer.
   * ------------------------------------------------------------------ */
  function accordions() {
    $$('[data-accordion]').forEach(function (acc, ai) {
      var multiple = acc.getAttribute('data-accordion-multiple') === 'true';
      var items = $$('[data-accordion-item]', acc);
      function set(item, open, animate) {
        var toggle = item.querySelector('[data-accordion-toggle]');
        var content = item.querySelector('[data-accordion-content]');
        if (!toggle || !content) return;
        item.setAttribute('data-accordion-state', open ? 'open' : 'closed');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!animate || !hasGsap() || reduceMotion) {
          content.style.height = open ? 'auto' : '0px';
          content.style.overflow = 'hidden';
          return;
        }
        gsap.to(content, { height: open ? 'auto' : 0, duration: 0.5, ease: 'expo.out', overwrite: true, onComplete: function () { if (window.ScrollTrigger) ScrollTrigger.refresh(); } });
      }
      items.forEach(function (item, i) {
        var toggle = item.querySelector('[data-accordion-toggle]');
        var content = item.querySelector('[data-accordion-content]');
        if (!toggle || !content) return;
        var id = 'lg-acc-' + ai + '-' + i;
        content.id = content.id || id;
        toggle.setAttribute('aria-controls', content.id);
        if (toggle.tagName !== 'BUTTON') { toggle.setAttribute('role', 'button'); toggle.setAttribute('tabindex', '0'); }
        set(item, item.hasAttribute('data-accordion-open'), false);
        function flip(e) {
          if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          var open = item.getAttribute('data-accordion-state') !== 'open';
          if (open && !multiple) items.forEach(function (other) { if (other !== item && other.getAttribute('data-accordion-state') === 'open') set(other, false, true); });
          set(item, open, true);
        }
        toggle.addEventListener('click', flip);
        if (toggle.tagName !== 'BUTTON') toggle.addEventListener('keydown', flip);
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Interactive floor plan
   * [data-floorplan]  (optional data-floorplan-default="verweyzaal")
   *   [data-room="verweyzaal"]          clickable room in the plan
   *   [data-room-item="verweyzaal"]     CMS item in the side panel (only the active one shows)
   * ------------------------------------------------------------------ */
  function floorplans() {
    $$('[data-floorplan]').forEach(function (plan) {
      var rooms = $$('[data-room]', plan);
      var items = $$('[data-room-item]', plan);
      if (!rooms.length) return;
      function select(key, animate) {
        rooms.forEach(function (r) {
          var on = r.getAttribute('data-room') === key;
          r.classList.toggle('is-active', on);
          r.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        items.forEach(function (it) {
          var on = it.getAttribute('data-room-item') === key;
          it.hidden = !on;
          if (on && animate && hasGsap() && !reduceMotion) gsap.fromTo(it, { autoAlpha: 0, y: '0.75em' }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'expo.out' });
        });
      }
      rooms.forEach(function (r) {
        var key = r.getAttribute('data-room');
        // no panels (variant 'Volledig'): the plan is only to look at, nothing to click
        var hasItem = items.length > 0 && items.some(function (it) { return it.getAttribute('data-room-item') === key; });
        if (!hasItem) { r.classList.add('is-static'); return; }
        if (r.tagName !== 'BUTTON' && r.tagName !== 'A') { r.setAttribute('role', 'button'); r.setAttribute('tabindex', '0'); }
        r.addEventListener('click', function (e) { e.preventDefault(); select(key, true); });
        r.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(key, true); } });
      });
      if (items.length) {
        var def = plan.getAttribute('data-floorplan-default') || items[0].getAttribute('data-room-item');
        select(def, false);
      }
    });
  }

  /* ------------------------------------------------------------------ *
   * Agenda: hide events that have ended, cap the number shown,
   * and hide the whole block when nothing is left (CMS can also switch it off).
   * [data-agenda] (data-agenda-max="3")  >  items with data-event-end="2026-12-09"
   * ------------------------------------------------------------------ */
  // Webflow binds dates in the site locale (nl): "februari 28, 2027". Map Dutch month names before parsing.
  var NL_MONTHS = { januari: 'january', februari: 'february', maart: 'march', mei: 'may', juni: 'june', juli: 'july', augustus: 'august', oktober: 'october' };
  function parseDate(raw) {
    var s = String(raw).toLowerCase().replace(/[a-z]+/g, function (w) { return NL_MONTHS[w] || w; });
    var d = new Date(s);
    return isNaN(d) ? new Date(raw) : d;
  }
  function agenda() {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    $$('[data-agenda]').forEach(function (block) {
      var max = num(block.getAttribute('data-agenda-max'), 0);
      var shown = 0;
      $$('[data-event-end]', block).forEach(function (item) {
        var raw = (item.getAttribute('data-event-end') || '').trim();
        var end = raw ? parseDate(raw) : null;
        var past = end && !isNaN(end) && end < today;
        var host = item.closest('.w-dyn-item') || item;
        if (past || (max && shown >= max)) { host.remove(); return; }
        shown++;
      });
      // nothing upcoming → CSS hides the block ([data-agenda-empty="true"])
      if (!shown) block.setAttribute('data-agenda-empty', 'true');
    });
  }

  /* ------------------------------------------------------------------ *
   * Job list on a job page: hide the job you are on
   * [data-jobs-exclude-current] list; items are links to /vacatures/<slug>
   * ------------------------------------------------------------------ */
  function jobs() {
    $$('[data-jobs-exclude-current]').forEach(function (list) {
      $$('a[href]', list).forEach(function (a) {
        if (a.pathname.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) {
          var host = a.closest('.w-dyn-item') || a;
          host.remove();
        }
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Prefill form fields from a bound attribute (e.g. the vacancy name)
   * <input data-prefill="Chef de partie">
   * ------------------------------------------------------------------ */
  function prefill() {
    $$('[data-prefill]').forEach(function (el) {
      var v = (el.getAttribute('data-prefill') || '').trim();
      if (v && !el.value) el.value = v;
    });
  }

  /* ------------------------------------------------------------------ *
   * Table of contents for the legal page
   * [data-toc] (empty list; template link = first child, optional)  ·  [data-toc-source] rich text
   * ------------------------------------------------------------------ */
  function slugify(s) {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function toc() {
    var list = document.querySelector('[data-toc]');
    var source = document.querySelector('[data-toc-source]');
    if (!list || !source) return;
    var heads = $$('h2', source);
    if (!heads.length) return;
    var template = list.querySelector('a');
    var tpl = template ? template.cloneNode(true) : null;
    list.innerHTML = '';
    var links = heads.map(function (h) {
      h.id = h.id || slugify(h.textContent);
      var a = tpl ? tpl.cloneNode(true) : document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent;
      a.classList.remove('is-active');
      list.appendChild(a);
      return a;
    });
    if (!window.ScrollTrigger) { links[0].classList.add('is-active'); return; }
    heads.forEach(function (h, i) {
      ScrollTrigger.create({
        trigger: h, start: 'top 40%', end: function () { return heads[i + 1] ? 'top 40%' : 'bottom top'; },
        endTrigger: heads[i + 1] || source,
        onToggle: function (self) { if (self.isActive) links.forEach(function (l, j) { l.classList.toggle('is-active', j === i); }); }
      });
    });
    links[0].classList.add('is-active');
    // Ids are set by this script, so the browser could not jump to #hash on load: do it now.
    var target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && heads.indexOf(target) > -1) {
      window.setTimeout(function () {
        if (lenis) lenis.scrollTo(target, { offset: -120, immediate: true });
        else target.scrollIntoView();
      }, 60);
    }
  }

  /* ------------------------------------------------------------------ *
   * Shared helpers: load a script once, and one modal (lightbox) for the
   * reservation widget and the video. The modal is built by the script, so
   * nothing has to be placed in Webflow; styles live in the global CSS (.lg-modal).
   * ------------------------------------------------------------------ */
  var scriptCache = {};
  function loadScript(src, attrs) {
    if (scriptCache[src]) return scriptCache[src];
    scriptCache[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      if (attrs) Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
      s.onload = resolve; s.onerror = reject;
      (attrs && attrs.parent || document.body).appendChild(s);
    });
    return scriptCache[src];
  }

  var modal = null;
  function getModal() {
    if (modal) return modal;
    var root = document.createElement('div');
    root.className = 'lg-modal';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.hidden = true;
    root.innerHTML = '<div class="lg-modal_backdrop" data-modal-close></div>' +
      '<div class="lg-modal_panel"><button type="button" class="lg-modal_close" data-modal-close aria-label="Sluiten"><span></span><span></span></button>' +
      '<div class="lg-modal_body"></div></div>';
    document.body.appendChild(root);
    var panel = root.querySelector('.lg-modal_panel');
    var body = root.querySelector('.lg-modal_body');
    var lastFocus = null, onClose = null, isOpen = false;
    var byKey = false;
    function close() {
      if (!isOpen) return;
      isOpen = false;
      var done = function () {
        root.hidden = true; root.className = 'lg-modal';
        if (onClose) onClose(body); onClose = null;
        startScroll();
        if (lastFocus) lastFocus.focus({ preventScroll: true, focusVisible: byKey }); byKey = false;
      };
      if (hasGsap() && !reduceMotion) {
        gsap.timeline({ onComplete: done })
          .to(panel, { y: '1.5em', autoAlpha: 0, duration: 0.35, ease: 'power2.in' }, 0)
          .to(root.querySelector('.lg-modal_backdrop'), { autoAlpha: 0, duration: 0.4, ease: 'power2.inOut' }, 0.05);
      } else done();
    }
    function open(kind, fill, closeCb) {
      lastFocus = document.activeElement;
      root.className = 'lg-modal is-' + kind;
      root.hidden = false;
      isOpen = true; onClose = closeCb || null;
      fill(body);
      stopScroll();
      if (hasGsap() && !reduceMotion) {
        gsap.fromTo(root.querySelector('.lg-modal_backdrop'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' });
        gsap.fromTo(panel, { y: '2em', scale: 0.97, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.9, ease: 'expo.out', delay: 0.05 });
      }
      root.querySelector('.lg-modal_close').focus({ preventScroll: true });
    }
    $$('[data-modal-close]', root).forEach(function (el) { el.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (isOpen && e.key === 'Escape') { byKey = true; close(); } });
    modal = { open: open, close: close, body: body };
    return modal;
  }

  /* ------------------------------------------------------------------ *
   * GoTable reservations. Every link to /reserveren (or [data-gotable]) opens our own modal
   * with GoTable's inline reservation widget (restaurant 130125). The widget is preloaded
   * into the (hidden) modal once the page is idle or a reserve link is hovered, so it is
   * usually ready the moment someone clicks. No floating GoTable widget/launcher any more:
   * its expand command is a message to its iframe and was lost when the iframe wasn't ready.
   * <html data-gotable-id="…">  other restaurant id
   * ------------------------------------------------------------------ */
  function gotable() {
    var sel = '[data-gotable], a[href$="/reserveren"], a[href*="/reserveren?"], a[href*="/reserveren#"]';
    var id = html.getAttribute('data-gotable-id') || '130125';
    var holder = null, readyAt = 0;

    function preload() {
      if (holder) return holder;
      var m = getModal();
      holder = document.createElement('div');
      holder.className = 'lg-modal_widget';
      holder.style.display = 'none'; // only shown in the reserve modal; never moved, so the iframe never reloads
      holder.innerHTML = '<p class="lg-modal_loading">Reserveringen laden…</p>';
      m.body.parentNode.appendChild(holder);
      var s = document.createElement('script');
      s.src = 'https://gotable.app/widget/' + id + '/inline.js?locale=nl&theme=320&style=legacy_inline';
      s.async = true;
      s.onerror = function () { holder.innerHTML = '<p class="lg-modal_loading">Het reserveringssysteem laadt niet. Bel ons op <a href="tel:+31235281555">023 528 15 55</a>.</p>'; };
      holder.appendChild(s);
      // drop the loading line as soon as GoTable's iframe is there
      var t0 = Date.now();
      (function ready() {
        var f = holder.querySelector('iframe');
        if (f) { var l = holder.querySelector('.lg-modal_loading'); if (l) l.remove(); if (!f.title) f.title = 'Reserveer een tafel bij Landgoed Groenendaal'; }
        var w = holder.querySelector('.reservation-widget-inline');
        if (w && w.reservationWidget && w.reservationWidget.embedHeight !== undefined) { if (!readyAt) readyAt = Date.now(); return; }
        if (Date.now() - t0 < 30000) setTimeout(ready, 150);
      })();
      return holder;
    }

    // Pre-select a date (and optionally guests) from the link: /reserveren?datum=2026-12-24&personen=2
    // or data-gotable-date="2026-12-24". Sent through GoTable's own API once its iframe is ready.
    function linkParams(link) {
      var date = '', guests = '';
      try {
        var u = new URL(link.getAttribute('href') || '', location.href);
        date = u.searchParams.get('datum') || u.searchParams.get('date') || '';
        guests = u.searchParams.get('personen') || u.searchParams.get('gasten') || '';
      } catch (err) {}
      date = link.getAttribute('data-gotable-date') || date;
      guests = link.getAttribute('data-gotable-guests') || guests;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = '';
      // a date in the past can't be booked (GoTable shows it wrongly): ignore it
      var today = new Date(); today.setHours(0, 0, 0, 0);
      if (date && new Date(date + 'T00:00:00') < today) date = '';
      var hash = {};
      if (date) hash.date = date;
      if (guests && /^\d+$/.test(guests)) hash.party_size = guests;
      return hash;
    }
    // GoTable's own page, for opening a reserve link in a new tab (cmd/ctrl/middle click)
    function hostedUrl(link) {
      var q = 'locale=nl&style=legacy_inline&theme=320', p = linkParams(link);
      Object.keys(p).forEach(function (k) { q += '&' + k + '=' + encodeURIComponent(p[k]); });
      return 'https://gotable.app/widget/' + id + '/setup?' + q;
    }
    function prefill(link) {
      var hash = linkParams(link);
      if (!hash.date && !hash.party_size) return;
      var t0 = Date.now();
      (function send() {
        var w = holder && holder.querySelector('.reservation-widget-inline');
        var api = w && w.reservationWidget;
        if (api && api.embedHeight !== undefined && !readyAt) readyAt = Date.now();
        // GoTable's in-frame API starts listening ~1 s after the form has loaded
        if (api && readyAt && Date.now() - readyAt > 1300) { api.setHash(hash); return; }
        if (Date.now() - t0 < 20000) setTimeout(send, 150);
      })();
    }

    function open(link) {
      var h = preload();
      if (link) prefill(link);
      var m = getModal(), panel = m.body.parentNode;
      // GoTable's legacy_inline form has its own title and a light background (#FCF7F4):
      // tight padding and the same background make modal and form one calm card
      m.open('reserve', function () {
        h.style.display = ''; panel.style.padding = '0.5em 0.5em 0.75em'; panel.style.backgroundColor = '#FCF7F4';
        panel.style.borderRadius = window.innerWidth > 767 ? '0.75em' : ''; panel.style.overflow = 'hidden auto';
      }, function () {
        h.style.display = 'none'; panel.style.padding = ''; panel.style.backgroundColor = ''; panel.style.borderRadius = ''; panel.style.overflow = '';
      });
    }

    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest(sel);
      if (!a) return;
      e.preventDefault();
      if (e.metaKey || e.ctrlKey || e.shiftKey) { window.open(hostedUrl(a), '_blank', 'noopener'); return; }
      // reserving from the open menu: close the menu first
      if (html.classList.contains('lg-menu-open')) document.dispatchEvent(new CustomEvent('lg:menu-close'));
      open(a);
    });
    document.addEventListener('auxclick', function (e) {
      var a = e.button === 1 && e.target.closest && e.target.closest(sel);
      if (!a) return;
      e.preventDefault();
      window.open(hostedUrl(a), '_blank', 'noopener');
    });
    ['pointerover', 'focusin', 'touchstart'].forEach(function (t) {
      document.addEventListener(t, function (e) { if (e.target.closest && e.target.closest(sel)) preload(); }, { passive: true });
    });
    var idle = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 2000); })(preload, { timeout: 5000 }); };
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
  }

  /* ------------------------------------------------------------------ *
   * Video lightbox: links to a video file (.mp4/.webm) or [data-video-lightbox="url"]
   * open in the modal and play. Used for "Bekijk de sfeerimpressie" in the home hero.
   * ------------------------------------------------------------------ */
  var VIDEO_URL = 'https://cdn.prod.website-files.com/6b0ffe7f7cb6b4967d2f7a36/6b1a9f63ffc4ade8a8f0c80d_lg-sfeerimpressie-1080.mp4';
  var VIDEO_POSTER = 'https://cdn.prod.website-files.com/6b0ffe7f7cb6b4967d2f7a36/6b1a9f77879f84467ba55385_lg-sfeerimpressie-poster.webp';
  function videoLightbox() {
    var sel = '[data-video-lightbox], a[href$=".mp4"], a[href$=".webm"], a[href*=".mp4?"]';
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest(sel);
      if (!a || e.metaKey || e.ctrlKey) return;
      var src = a.getAttribute('data-video-lightbox') || a.getAttribute('href');
      if (!src) return;
      e.preventDefault();
      getModal().open('video', function (body) {
        var v = document.createElement('video');
        v.className = 'lg-modal_video';
        v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
        var poster = a.getAttribute('data-video-poster') || (src.indexOf(VIDEO_URL) === 0 ? VIDEO_POSTER : '');
        if (poster) v.poster = poster;
        var webm = a.getAttribute('data-video-webm');
        if (webm) { var s1 = document.createElement('source'); s1.src = webm; s1.type = 'video/webm'; v.appendChild(s1); }
        var s2 = document.createElement('source'); s2.src = src; s2.type = /\.webm/.test(src) ? 'video/webm' : 'video/mp4'; v.appendChild(s2);
        body.appendChild(v);
        var p = v.play(); if (p && p.catch) p.catch(function () {});
      }, function (body) {
        var v = body.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); }
        body.innerHTML = '';
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Wedding moments — Osmo "Showcase Slider" pattern (Smooothy + GSAP)
   * [data-showcase-slider]
   *   [data-showcase-slider-list]          loop (items are moved out of slot/CMS wrappers)
   *     [data-showcase-slider-item]        one moment
   *       [data-showcase-slider-frame] > img   cover (click / Enter opens)
   *       [data-showcase-slider-title] [data-showcase-slider-subtitle]
   *       [data-showcase-slider-gallery] img   extra photos (hidden)
   *       [data-showcase-slider-details]       text for the details slot (hidden)
   *   [data-showcase-slider-bar]           shown while browsing
   *   [data-showcase-slider-viewer]        project view
   *     [data-showcase-slider-viewer-track]   a list per opened moment is built in here
   *     [data-showcase-slider-current] [data-showcase-slider-close] [data-showcase-slider-prev] [data-showcase-slider-next]
   *     [data-showcase-slider-slot="details"]
   * Sizes are CSS variables on [data-showcase-slider] (--sc-slot, --sc-grow, --sc-viewer-slot).
   * ------------------------------------------------------------------ */
  var SMOOOTHY = 'https://cdn.jsdelivr.net/npm/smooothy@0.0.35/dist/smooothy.min.js';
  function showcase() {
    var roots = $$('[data-showcase-slider]');
    if (!roots.length || !hasGsap()) return;
    loadScript(SMOOOTHY).then(function () {
      roots.forEach(function (root) { safe('showcase-init', function () { initShowcase(root); }); });
    });
  }
  function initShowcase(root) {
    if (!window.Smooothy) return;
    var list = root.querySelector('[data-showcase-slider-list]');
    var viewer = root.querySelector('[data-showcase-slider-viewer]');
    if (!list || !viewer) return;
    var items = $$('[data-showcase-slider-item]', list);
    if (items.length < 2) return;
    // Smooothy drives list.children: lift the items out of slot / CMS wrappers
    items.forEach(function (it) { list.appendChild(it); });
    $$(':scope > :not([data-showcase-slider-item])', list).forEach(function (el) { el.remove(); });

    var parallaxStrength = 8;
    var count = items.length;
    // endless row: repeat the moments until the loop is wider than the screen, so no gap ever shows while wrapping
    var slotPx = items[0].offsetWidth || 320;
    var reps = Math.max(2, Math.ceil((window.innerWidth * 2.5) / (slotPx * count)));
    var slides = items.slice();
    for (var r = 1; r < reps; r++) {
      items.forEach(function (it) {
        var c = it.cloneNode(true);
        c.setAttribute('aria-hidden', 'true');
        c.removeAttribute('id');
        $$('[id]', c).forEach(function (el) { el.removeAttribute('id'); });
        list.appendChild(c);
        slides.push(c);
      });
    }
    var orig = function (k) { return ((k % count) + count) % count; };
    var frames = slides.map(function (it) { return it.querySelector('[data-showcase-slider-frame]'); });
    var images = frames.map(function (f) { return f.querySelector('img'); });
    var bar = root.querySelector('[data-showcase-slider-bar]');
    var stage = viewer.querySelector('[data-showcase-slider-viewer-track]');
    var currentEl = viewer.querySelector('[data-showcase-slider-current]');
    var detailsSlot = viewer.querySelector('[data-showcase-slider-slot="details"]');
    var prevBtn = viewer.querySelector('[data-showcase-slider-prev]');
    var nextBtn = viewer.querySelector('[data-showcase-slider-next]');
    var closeBtn = viewer.querySelector('[data-showcase-slider-close]');
    // the open view is a popup over the page: own backdrop + close button, lives in <body>
    var backdrop = document.createElement('div');
    backdrop.className = 'showcase_backdrop';
    viewer.insertBefore(backdrop, viewer.firstChild);
    var xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = 'lg-modal_close showcase_close';
    xBtn.setAttribute('aria-label', 'Sluiten');
    xBtn.innerHTML = '<span></span><span></span>';
    viewer.appendChild(xBtn);
    viewer.classList.add('is-popup');
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    document.body.appendChild(viewer);
    var chrome = $$('.moments_viewer-controls, [data-showcase-slider-slot]', viewer).concat([xBtn]);
    viewer.hidden = false;
    viewer.inert = true;
    root.setAttribute('data-showcase-slider-state', 'closed');

    var projects = [], active = null, activeIndex = -1, isOpen = false, busy = false, pointerStartX = 0;
    var centerX = function (el) { return el.getBoundingClientRect().left + el.offsetWidth / 2; };
    var offset = function (from, to) {
      var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      return { x: a.x - b.x + (a.width - b.width) / 2, y: a.y - b.y + (a.height - b.height) / 2, scale: a.width / b.width };
    };
    var matchInput = function (slider) {
      var w = slider.viewport.itemWidth || 1;
      slider.config.dragSensitivity = 1 / w;
      slider.config.scrollSensitivity = 2000 / w;
    };
    var wasDrag = function (e) { return e.detail !== 0 && Math.abs(e.clientX - pointerStartX) > 6; };
    var createTrack = function (slider, imgs, loop) {
      return { slider: slider, loop: loop, setters: imgs.map(function (img) { return gsap.quickSetter(img, 'xPercent'); }) };
    };
    var renderParallax = function (track) {
      var sl = track.slider;
      var n = track.setters.length;
      var ratio = sl.viewport.itemWidth / (sl.viewport.wrapperWidth / 2 || 1);
      var strength = reduceMotion ? 0 : parallaxStrength;
      track.setters.forEach(function (setX, i) {
        var pos = track.loop ? gsap.utils.wrap(-n / 2, n / 2, i + sl.current) : i + sl.current;
        setX(-pos * ratio * strength);
      });
    };

    // closed row starts on the content edge (same left as the title), not centred
    var edge = root.querySelector('.container-large');
    var alignLeft = function () {
      var l = edge ? edge.getBoundingClientRect().left - list.getBoundingClientRect().left : 0;
      list.style.setProperty('--sc-left', Math.max(0, Math.round(l)) + 'px');
    };
    alignLeft();
    window.addEventListener('resize', alignLeft);
    // move an endless slider to slide k along the shortest way round
    var goNear = function (sl, k, n) {
      var t = Math.round(-sl.target);
      var d = (((k - t) % n) + n) % n;
      if (d > n / 2) d -= n;
      sl.target = -(t + d);
    };
    var base = new window.Smooothy(list, { infinite: true, snap: true, onResize: matchInput });
    var baseTrack = createTrack(base, images, true);
    list.addEventListener('scroll', function () { list.scrollLeft = 0; });

    function bestSrc(img) {
      // prefer the largest srcset candidate for the big view
      var set = img.getAttribute('srcset');
      if (!set) return img.currentSrc || img.src;
      var best = set.split(',').map(function (c) { var p = c.trim().split(/\s+/); return { u: p[0], w: parseInt(p[1], 10) || 0 }; })
        .sort(function (x, y) { return y.w - x.w; })[0];
      return best ? best.u : img.src;
    }
    function updateViewer() {
      // endless in both directions: arrows always active
      if (prevBtn) prevBtn.removeAttribute('disabled');
      if (nextBtn) nextBtn.removeAttribute('disabled');
    }
    function buildProject(index) {
      if (projects[index]) return projects[index];
      var item = items[index];
      var seen = {};
      var sources = [images[index]].concat($$('[data-showcase-slider-gallery] img', item)).filter(function (img) {
        var key = (img.getAttribute('src') || '').split('?')[0];
        if (!key || seen[key]) return false; seen[key] = true; return true;
      });
      var vlist = document.createElement('div');
      vlist.className = 'showcase_viewer-list';
      stage.appendChild(vlist);
      var vFrames = [], vImages = [];
      // repeat the photos so the endless open view never shows a gap
      var vw = window.innerWidth, slot = Math.min(vw * 0.86, 760);
      var vReps = Math.max(2, Math.ceil((vw * 2.5) / (slot * sources.length)));
      var all = [];
      for (var vr = 0; vr < vReps; vr++) all = all.concat(sources);
      var nSrc = sources.length;
      all.forEach(function (src, si) {
        var slide = document.createElement('div');
        slide.className = 'showcase_slide';
        slide.setAttribute('role', 'group');
        slide.setAttribute('aria-label', ((si % nSrc) + 1) + ' van ' + nSrc);
        if (si >= nSrc) slide.setAttribute('aria-hidden', 'true');
        var frame = document.createElement('div');
        frame.className = 'showcase_frame';
        var img = document.createElement('img');
        if (src.getAttribute('srcset')) {
          img.setAttribute('srcset', src.getAttribute('srcset'));
          img.setAttribute('sizes', 'min(90vw, 760px)');
        }
        img.src = bestSrc(src);
        img.alt = src.getAttribute('alt') || '';
        img.draggable = false;
        img.decoding = 'async';
        frame.appendChild(img);
        slide.appendChild(frame);
        frame.addEventListener('click', function (e) { if (!wasDrag(e) && !busy) goNear(projects[index].slider, si, all.length); });
        vlist.appendChild(slide);
        vFrames.push(frame); vImages.push(img);
      });
      var slider = new window.Smooothy(vlist, {
        infinite: true, snap: true, onResize: matchInput,
        onSlideChange: function () { updateViewer(); }
      });
      vlist.addEventListener('scroll', function () { vlist.scrollLeft = 0; });
      projects[index] = { list: vlist, slider: slider, frames: vFrames, images: vImages, track: createTrack(slider, vImages, true) };
      return projects[index];
    }
    function setOpen(open) {
      isOpen = open;
      root.setAttribute('data-showcase-slider-state', open ? 'open' : 'closed');
      viewer.classList.toggle('is-open', open);
      html.classList.toggle('lg-popup-open', open);
      list.inert = open;
      viewer.inert = !open;
      base.paused = open;
      if (lenis) { if (open) lenis.stop(); else lenis.start(); }
      html.style.overflow = open ? 'hidden' : '';
    }
    function open(k, fromKeyboard) {
      if (busy || isOpen) return;
      busy = true;
      var index = orig(k);
      activeIndex = k;
      base.target = base.current;
      projects.forEach(function (p) { p.list.classList.remove('is-active'); });
      active = buildProject(index);
      active.list.classList.add('is-active');
      if (currentEl) { var t = items[index].querySelector('[data-showcase-slider-title]'); currentEl.textContent = t ? t.textContent.trim() : ''; }
      if (detailsSlot) { var d = items[index].querySelector('[data-showcase-slider-details]'); detailsSlot.innerHTML = d ? d.innerHTML : ''; }
      setOpen(true);
      active.slider.current = active.slider.target = 0;
      active.slider.paused = false;
      active.slider.resize();
      renderParallax(active.track);
      updateViewer();
      var move = offset(frames[k], active.frames[0]);
      var push = window.innerWidth * 0.25;
      var tl = gsap.timeline({ defaults: { ease: 'expo.inOut' }, onComplete: function () { busy = false; } });
      var first = active.frames[0];
      tl.set(frames[k], { autoAlpha: 0 })
        .fromTo(backdrop, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, 0)
        .fromTo(active.frames[0], { x: move.x, y: move.y, scale: move.scale }, { x: 0, y: 0, scale: 1, duration: 1 }, 0)
        .fromTo(active.images[0], { xPercent: gsap.getProperty(images[k], 'xPercent') }, { xPercent: gsap.getProperty(active.images[0], 'xPercent'), duration: 1 }, 0)
        .fromTo(active.frames.slice(1), { x: function (i, el) { return Math.sign(centerX(el) - centerX(first)) * push; }, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.9, ease: 'expo.out', stagger: 0.03 }, 0.45)
        .fromTo(chrome, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: 'power1.out' }, 0.5);
      if (fromKeyboard) tl.call(function () { xBtn.focus({ preventScroll: true }); }, null, 0.6);
      if (reduceMotion) tl.progress(1);
    }
    function close() {
      if (busy || !isOpen) return;
      busy = true;
      var cur = active.slider.currentSlide || 0;
      var frame = active.frames[cur];
      var move = offset(frames[activeIndex], frame);
      var push = window.innerWidth * 0.2;
      var tl = gsap.timeline({
        defaults: { ease: 'expo.inOut' },
        onComplete: function () {
          gsap.set(active.frames.concat([frames[activeIndex]]), { clearProps: 'transform,opacity,visibility' });
          active.slider.paused = true;
          setOpen(false);
          busy = false;
          frames[activeIndex].focus({ preventScroll: true });
        }
      });
      tl.to(frame, { x: '+=' + move.x, y: '+=' + move.y, scale: move.scale, duration: 0.9 }, 0)
        .to(active.images[cur], { xPercent: gsap.getProperty(images[activeIndex], 'xPercent'), duration: 0.9 }, 0)
        .to(active.frames.filter(function (f) { return f !== frame; }), {
          x: function (i, el) { return Math.sign(centerX(el) - centerX(frame)) * push; },
          autoAlpha: 0, duration: 0.5, ease: 'power3.in'
        }, 0)
        .to(chrome, { autoAlpha: 0, duration: 0.3, ease: 'power1.out' }, 0)
        .to(backdrop, { autoAlpha: 0, duration: 0.45, ease: 'power2.inOut' }, 0.4)
        .set(frames[activeIndex], { autoAlpha: 1 }, 0.9)
        .set(frame, { autoAlpha: 0 }, 0.9);
      if (reduceMotion) tl.progress(1);
    }

    root.addEventListener('pointerdown', function (e) { pointerStartX = e.clientX; }, true);
    frames.forEach(function (frame, i) {
      if (frame.tagName !== 'BUTTON' && frame.tagName !== 'A') { frame.setAttribute('role', 'button'); frame.setAttribute('tabindex', '0'); }
      if (i >= count) frame.setAttribute('tabindex', '-1');
      var t = items[orig(i)].querySelector('[data-showcase-slider-title]');
      if (t) frame.setAttribute('aria-label', t.textContent.trim() + ' openen');
      frame.addEventListener('click', function (e) { if (!wasDrag(e)) open(i, e.detail === 0); });
      frame.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i, true); } });
      frame.addEventListener('focus', function () {
        if (isOpen || !frame.matches(':focus-visible')) return;
        goNear(base, i, slides.length);
      });
    });
    if (closeBtn) closeBtn.addEventListener('click', function (e) { e.preventDefault(); close(); });
    xBtn.addEventListener('click', function (e) { e.preventDefault(); close(); });
    backdrop.addEventListener('click', function () { close(); });
    if (prevBtn) prevBtn.addEventListener('click', function (e) { e.preventDefault(); if (active) active.slider.goToPrev(); });
    if (nextBtn) nextBtn.addEventListener('click', function (e) { e.preventDefault(); if (active) active.slider.goToNext(); });
    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight' && active) active.slider.goToNext();
      if (e.key === 'ArrowLeft' && active) active.slider.goToPrev();
    });
    gsap.ticker.add(function () {
      if (!isOpen) { base.update(); renderParallax(baseTrack); }
      if (isOpen && !busy) { active.slider.update(); renderParallax(active.track); }
    });
  }

  /* ------------------------------------------------------------------ *
   * History timeline (Het landgoed, [Section] Tijdlijn)
   * All sizes: the section stays in place and the years slide left along a straight line,
   * about one screen of scrolling per year (as on johnhardy.com). The gold line fills,
   * every dot lights up as it passes and a large year in the background follows along.
   * Designer and no-JS: the static row of years (nothing is hidden in CSS).
   * ------------------------------------------------------------------ */
  function timeline() {
    if (!hasGsap() || !window.ScrollTrigger || reduceMotion) return;
    $$('.timeline_section').forEach(function (sec) {
      var list = sec.querySelector('.timeline_list');
      var items = list ? $$('.timeline_item', list) : [];
      if (items.length < 2) return;
      list.removeAttribute('data-reveal-group');
      list.classList.add('is-tl');
      var track = document.createElement('div'); track.className = 'timeline_track'; track.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('div'); fill.className = 'timeline_fill';
      track.appendChild(fill); list.appendChild(track);
      var ghost = document.createElement('div'); ghost.className = 'timeline_ghost'; ghost.setAttribute('aria-hidden', 'true');
      sec.appendChild(ghost);
      var data = items.map(function (it) {
        var y = it.querySelector('.timeline_year'), t = it.querySelector('.timeline_text'), d = it.querySelector('.timeline_dot');
        var label = y ? y.textContent.trim() : '';
        var nums = label.match(/\d{3,4}/g) || [];
        return { el: it, year: y, text: t, dot: d, label: label, last: nums.length ? +nums[nums.length - 1] : null, single: /^\d{4}$/.test(label) };
      });
      var setGhost = function (i) {
        var d = data[Math.max(0, i)];
        var txt = d.last ? String(d.last) : d.label;
        if (ghost.textContent !== txt) { ghost.textContent = txt; gsap.fromTo(ghost, { autoAlpha: 0, yPercent: 8 }, { autoAlpha: 1, yPercent: 0, duration: 0.6, ease: 'expo.out', overwrite: true }); }
      };
      // Horizontal timeline (as on johnhardy.com): the section stays in place while the years slide to the left,
      // about one screen of scrolling per year. The movement follows the scroll 1:1 (Lenis gives the easing);
      // a fixed point (NOW x a step in from the left) decides which year is lit.
      gsap.matchMedia().add({ desk: '(min-width: 768px)', mob: '(max-width: 767px)' }, function (ctx) {
        var desk = ctx.conditions.desk, n = data.length;
        var W = desk ? 24 : 13, G = desk ? 9 : 3, NOW = 0.95;
        list.classList.add('is-row', 'is-h');
        gsap.set(list, { display: 'flex', flexWrap: 'nowrap', columnGap: G + 'em', rowGap: 0 });
        data.forEach(function (d) { gsap.set(d.el, { flex: '0 0 ' + W + 'em', width: W + 'em', maxWidth: 'none' }); });
        var step = 1, D = 1, TW = 1;
        var measure = function () {
          step = data[1].el.offsetLeft - data[0].el.offsetLeft;
          D = step * (n - 1);
          TW = D + Math.max(list.clientWidth, window.innerWidth);
          track.style.right = 'auto'; track.style.width = TW + 'px';
        };
        var perStep = function () { return window.innerHeight * (desk ? 0.9 : 0.75); };
        var lit = data.map(function (d) {
          var t = gsap.timeline({ paused: true });
          t.fromTo(d.dot, { scale: 1, backgroundColor: '#F2EDE4', boxShadow: 'inset 0 0 0 1px rgba(71,47,25,0.35)' }, { scale: 1.9, backgroundColor: '#B8995A', boxShadow: 'inset 0 0 0 1px rgba(184,153,90,1)', duration: 0.18, ease: 'back.out(3)' }, 0)
            .to(d.dot, { scale: 1, duration: 0.3, ease: 'power2.out' }, 0.2)
            .fromTo([d.year, d.text].filter(Boolean), { autoAlpha: 0.28 }, { autoAlpha: 1, duration: 0.45, ease: 'power2.out', stagger: 0.06 }, 0);
          return { t: t, on: false };
        });
        gsap.set(data.map(function (d) { return [d.year, d.text]; }).flat().filter(Boolean), { autoAlpha: 0.28 });
        var update = function (p) {
          gsap.set(fill, { scaleX: Math.min(1, (NOW * step + p * D) / TW) });
          var idx = 0;
          lit.forEach(function (x, i) {
            var on = i === 0 || p >= (i - NOW) / (n - 1);
            if (on) idx = i;
            if (on !== x.on) { x.on = on; if (on) x.t.timeScale(1).play(); else x.t.timeScale(2).reverse(); }
          });
          setGhost(idx);
        };
        measure();
        var tw = gsap.to(list, {
          x: function () { return -D; }, ease: 'none',
          scrollTrigger: {
            trigger: sec, pin: sec, scrub: true, refreshPriority: 1, invalidateOnRefresh: true,
            start: function () { return sec.offsetHeight < window.innerHeight ? 'center center' : 'top top'; },
            end: function () { return '+=' + Math.round((n - 1) * perStep()); },
            onRefreshInit: measure,
            onUpdate: function (self) { update(self.progress); }
          }
        });
        update(tw.scrollTrigger.progress);
        return function () {
          tw.scrollTrigger && tw.scrollTrigger.kill(); tw.kill(); lit.forEach(function (x) { x.t.kill(); });
          list.classList.remove('is-row', 'is-h'); track.style.width = ''; track.style.right = '';
          gsap.set([list, fill].concat(data.map(function (d) { return [d.el, d.dot, d.year, d.text]; }).flat().filter(Boolean)), { clearProps: 'all' });
        };
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Subtle image parallax (as on ownprimland.com)
   * [data-parallax="inner"]  wrapper that clips; its <img> drifts a few % inside the frame
   * [data-parallax="hero"]   same, but starts at rest and sinks while the hero scrolls away
   * [data-parallax="drift"]  the whole block moves slightly against the scroll (desktop only)
   * data-parallax-amount="6" percentage (inner/hero: of the image, drift: of the block)
   * The image is scaled up a touch in CSS (html.lg-js only, never in the Designer).
   * ------------------------------------------------------------------ */
  function parallax() {
    var els = $$('[data-parallax]');
    if (!els.length || reduceMotion || !hasGsap() || !window.ScrollTrigger) return;
    gsap.matchMedia().add({ desktop: '(min-width: 992px)', touch: '(max-width: 991px)' }, function (ctx) {
      var desktop = ctx.conditions.desktop;
      els.forEach(function (wrap) {
        var type = wrap.getAttribute('data-parallax') || 'inner';
        var amount = num(wrap.getAttribute('data-parallax-amount'), type === 'drift' ? 8 : 6) * (desktop ? 1 : 0.6);
        if (type === 'drift') {
          if (!desktop) return;
          gsap.fromTo(wrap, { yPercent: amount }, { yPercent: -amount, ease: 'none', scrollTrigger: { trigger: wrap, start: 'top bottom', end: 'bottom top', scrub: true } });
          return;
        }
        var img = wrap.tagName === 'IMG' ? wrap : wrap.querySelector('img');
        if (!img) return;
        if (type === 'hero') {
          gsap.fromTo(img, { '--lg-py': '0%' }, { '--lg-py': amount + '%', ease: 'none', scrollTrigger: { trigger: wrap, start: 'top top', end: 'bottom top', scrub: true } });
        } else {
          gsap.fromTo(img, { '--lg-py': -amount + '%' }, { '--lg-py': amount + '%', ease: 'none', scrollTrigger: { trigger: wrap, start: 'top bottom', end: 'bottom top', scrub: true } });
        }
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Magnifier on the floor plan: Osmo Supply "Glass Lens Zoom", tuned to a plain, sharp
   * magnifier (no distortion, colour split, shine or stretch; thin brown outline + soft shadow).
   * [data-glass-lens] on the plan canvas; data-glass-lens-zoom / -size / -distortion / -src
   * (-src = the 4086 px plan, loaded on first hover). Touch: press and hold.
   * ------------------------------------------------------------------ */
  function glassLens() {
      if (!document.querySelector("[data-glass-lens]")) return;
    const defaults = {
      zoom: 2.5, // magnification at the centre of the lens
      size: 14, // lens diameter in em
      distortion: 0, // 0 is a flat zoom, 0.9 bends hard towards the rim
    };

    const aberration = 0; // no colour split: plain, sharp magnifier
    const highlight = 0; // no glass shine
    const rimWidth = 0.75; // px, thin brown outline (see uRing)
    const innerShadow = 0;
    const dropShadow = 0.22; // soft shadow so the lens stands off the plan
    const followSpeed = 24; // how quickly the lens catches up with the cursor
    const stretchStrength = 0; // no stretching: stays a clean circle
    const holdDelay = 250; // ms a finger rests on an image before the lens shows
    const fingerClearance = 2; // em between the finger and the bottom of the lens

    const holdTolerance = 10;
    const settleSpeed = 10;
    const maxLayers = 4;
    const maxTextures = 12;
    const maxPixelRatio = 2;
    const enterSpring = { stiffness: 300, damping: 35 };
    const leaveSpring = { stiffness: 420, damping: 41 };
    const stretchSpring = { stiffness: 200, damping: 15 };
    const lightDirection = [-0.7071, -0.7071];

    const vertexSource = `
      attribute vec2 aPosition;
      uniform vec4 uQuad;
      uniform vec2 uViewport;

      void main() {
        vec2 pixel = uQuad.xy + aPosition * uQuad.zw;
        vec2 clip = pixel / uViewport * 2.0 - 1.0;
        gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
      }
    `;

    const fragmentSource = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif

      uniform sampler2D uTextures[4];
      uniform vec4 uImageRects[4];
      uniform vec4 uDrawRects[4];
      uniform float uCorners[4];
      uniform vec3 uBackdrops[4];
      uniform float uLayerCount;
      uniform vec2 uCenter;
      uniform vec2 uSource;
      uniform float uRadius;
      uniform float uScale;
      uniform vec2 uStretchDirection;
      uniform float uStretch;
      uniform float uZoom;
      uniform float uDistortion;
      uniform float uAberration;
      uniform float uHighlight;
      uniform float uRim;
      uniform vec3 uRing;
      uniform float uInnerShadow;
      uniform float uDropShadow;
      uniform vec2 uLight;
      uniform vec3 uBackground;
      uniform float uPixelRatio;
      uniform float uCanvasHeight;

      vec2 toLens(vec2 local, vec2 perpendicular, float radius) {
        return vec2(
          dot(local, uStretchDirection) / (1.0 + uStretch),
          dot(local, perpendicular) / (1.0 - uStretch * 0.4)
        ) / radius;
      }

      float insideRoundedRect(vec2 point, vec4 rect, float corner) {
        vec2 halfSize = rect.zw * 0.5;
        vec2 local = abs(point - rect.xy - halfSize) - halfSize + corner;
        float distance = length(max(local, 0.0)) + min(max(local.x, local.y), 0.0) - corner;
        return 1.0 - smoothstep(-0.5, 0.5, distance);
      }

      vec4 addLayer(vec4 result, sampler2D image, vec4 imageRect, vec4 drawRect, float corner, vec3 backdrop, vec2 point) {
        vec2 uv = clamp((point - drawRect.xy) / drawRect.zw, 0.0, 1.0);
        vec4 texel = texture2D(image, uv);
        vec3 color = mix(backdrop, texel.rgb, texel.a);
        float inside = insideRoundedRect(point, imageRect, corner);
        return vec4(mix(result.rgb, color, inside), max(result.a, inside));
      }

      vec4 sampleImages(vec2 point) {
        vec4 result = vec4(0.0);
        if (uLayerCount > 3.5) result = addLayer(result, uTextures[3], uImageRects[3], uDrawRects[3], uCorners[3], uBackdrops[3], point);
        if (uLayerCount > 2.5) result = addLayer(result, uTextures[2], uImageRects[2], uDrawRects[2], uCorners[2], uBackdrops[2], point);
        if (uLayerCount > 1.5) result = addLayer(result, uTextures[1], uImageRects[1], uDrawRects[1], uCorners[1], uBackdrops[1], point);
        result = addLayer(result, uTextures[0], uImageRects[0], uDrawRects[0], uCorners[0], uBackdrops[0], point);
        return result;
      }

      void main() {
        vec2 pixel = vec2(gl_FragCoord.x, uCanvasHeight - gl_FragCoord.y) / uPixelRatio;
        vec2 local = pixel - uCenter;
        vec2 perpendicular = vec2(-uStretchDirection.y, uStretchDirection.x);
        float radius = max(uRadius * uScale, 0.001);

        vec2 lens = toLens(local, perpendicular, radius);
        float dist = length(lens);
        float mask = 1.0 - smoothstep(1.0 - 1.5 / radius, 1.0, dist);

        float shadowDist = length(toLens(local - vec2(0.0, radius * 0.1), perpendicular, radius));
        float shadowAlpha = uDropShadow * clamp(uScale, 0.0, 1.0) * (1.0 - smoothstep(0.8, 1.35, shadowDist));

        if (mask <= 0.0) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, shadowAlpha);
          return;
        }

        vec2 circle = uStretchDirection * lens.x + perpendicular * lens.y;
        float bend = (1.0 - uDistortion * (1.0 - dist * dist)) / (1.0 - uDistortion);
        vec2 offset = circle * radius * bend / uZoom;

        float edge = smoothstep(0.5, 1.0, dist);
        vec4 red = sampleImages(uSource + offset * (1.0 + uAberration * edge));
        vec4 green = sampleImages(uSource + offset);
        vec4 blue = sampleImages(uSource + offset * (1.0 - uAberration * edge));

        vec3 premultiplied = vec3(red.r, green.g, blue.b) + uBackground * (1.0 - vec3(red.a, green.a, blue.a));
        float alpha = 1.0;

        vec2 normal = dist > 0.0001 ? circle / dist : vec2(0.0);
        float facing = dot(normal, uLight);

        float innerShade = uInnerShadow * smoothstep(0.8, 1.0, dist) * (0.55 - 0.45 * facing);
        premultiplied *= 1.0 - innerShade;

        float edgeDistance = max((1.0 - dist) * radius - 0.75, 0.0);
        float lit = pow(max(facing, 0.0), 2.0);
        float line = exp(-edgeDistance / max(uRim, 0.1));
        float glow = exp(-edgeDistance / (uRim * 5.0));
        float highlight = uHighlight * min(line * (0.15 + 0.85 * lit) + glow * lit * 0.2, 1.0);
        premultiplied = premultiplied * (1.0 - highlight) + vec3(highlight);
        premultiplied = mix(premultiplied, uRing, line * 0.9);

        premultiplied *= mask;
        alpha *= mask;

        gl_FragColor = vec4(premultiplied, alpha + shadowAlpha * (1.0 - alpha));
      }
    `;

    const pointer = { x: 0, y: 0, inside: false, isTouch: false };
    const touch = { id: null, timer: null, startX: 0, startY: 0, target: null, element: null, callout: "", holding: false };
    const lens = { x: 0, y: 0, previousX: 0, previousY: 0 };
    const view = { zoom: defaults.zoom, size: defaults.size, distortion: defaults.distortion };
    const scale = { value: 0, velocity: 0, target: 0 };
    const stretch = { value: 0, velocity: 0, directionX: 1, directionY: 0 };
    const textures = new Map();
    const shapes = new Map();
    const visibleTargets = new Set();

    let renderer = null;
    let rendererFailed = false;
    let fallbackLens = null;
    let colorProbe = null;
    let active = null;
    let frame = null;
    let probeFrame = null;
    let frameCount = 0;
    let lastTime = 0;

    function clamp(value, min, max) {
      return Math.min(Math.max(value, min), max);
    }

    function readSettings(target) {
      const settings = {};
      Object.keys(defaults).forEach((key) => {
        const value = parseFloat(target.getAttribute("data-glass-lens-" + key));
        settings[key] = Number.isFinite(value) ? value : defaults[key];
      });
      settings.zoom = clamp(settings.zoom, 1, 10);
      settings.size = clamp(settings.size, 1, 100);
      settings.distortion = clamp(settings.distortion, 0, 0.9);
      return settings;
    }

    function getImage(target) {
      return target.tagName === "IMG" ? target : target.querySelector("img");
    }

    function setupProgram(gl) {
      function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
      }

      const vertexShader = compile(gl.VERTEX_SHADER, vertexSource);
      const fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource);
      if (!vertexShader || !fragmentShader) return null;

      const program = gl.createProgram();
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const positionLocation = gl.getAttribLocation(program, "aPosition");
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

      const uniforms = {};
      const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let index = 0; index < uniformCount; index++) {
        const name = gl.getActiveUniform(program, index).name;
        uniforms[name.replace("[0]", "")] = gl.getUniformLocation(program, name);
      }

      return {
        uniforms,
        isWebGL2: typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext,
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      };
    }

    function createRenderer() {
      const memberCanvas = document.querySelector("canvas[data-glass-lens-canvas]");
      const canvas = memberCanvas || document.createElement("canvas");
      const options = { alpha: true, premultipliedAlpha: true, antialias: false };
      const gl = canvas.getContext("webgl2", options) || canvas.getContext("webgl", options);
      if (!gl) return null;

      const setup = setupProgram(gl);
      if (!setup) return null;

      if (!memberCanvas) {
        canvas.setAttribute("data-glass-lens-canvas", "");
        canvas.setAttribute("aria-hidden", "true");
        Object.assign(canvas.style, {
          position: "fixed",
          inset: "0",
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: "2147483000",
        });
        document.documentElement.appendChild(canvas);
      }

      const created = { canvas, gl, lost: false, ...setup };

      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        created.lost = true;
        textures.clear();
        if (active) active.fallback = true;
      });

      canvas.addEventListener("webglcontextrestored", () => {
        const restored = setupProgram(gl);
        if (restored) Object.assign(created, restored, { lost: false });
      });

      return created;
    }

    function getFallbackLens() {
      if (fallbackLens) return fallbackLens;

      fallbackLens = document.createElement("div");
      fallbackLens.setAttribute("data-glass-lens-fallback", "");
      fallbackLens.setAttribute("aria-hidden", "true");
      Object.assign(fallbackLens.style, {
        position: "fixed",
        top: "0",
        left: "0",
        display: "none",
        borderRadius: "50%",
        backgroundRepeat: "no-repeat",
        boxShadow: "inset 0 0 0 1px rgba(71, 47, 25, 0.9), 0 0.5em 1.5em rgba(0, 0, 0, 0.2)",
        pointerEvents: "none",
        zIndex: "2147483000",
      });
      document.documentElement.appendChild(fallbackLens);

      return fallbackLens;
    }

    function hideFallbackLens() {
      if (fallbackLens) fallbackLens.style.display = "none";
    }

    function resizeCanvas() {
      if (!renderer) return;
      const { canvas } = renderer;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
      const width = Math.round(canvas.clientWidth * pixelRatio);
      const height = Math.round(canvas.clientHeight * pixelRatio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    }

    async function prepareSource(source) {
      const longestSide = Math.max(source.naturalWidth, source.naturalHeight);
      const ratio = Math.min(1, renderer.maxTextureSize / longestSide);
      const width = Math.max(1, Math.floor(source.naturalWidth * ratio));
      const height = Math.max(1, Math.floor(source.naturalHeight * ratio));

      if (typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(source, { resizeWidth: width, resizeHeight: height, resizeQuality: "high", premultiplyAlpha: "none" });
          if (bitmap.width <= renderer.maxTextureSize && bitmap.height <= renderer.maxTextureSize) return bitmap;
          bitmap.close();
        } catch (error) {}
      }

      if (ratio === 1) return source;

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(source, 0, 0, width, height);
      return canvas;
    }

    function uploadTexture(entry, pixels) {
      const { gl, isWebGL2 } = renderer;
      const isPowerOfTwo = (value) => (value & (value - 1)) === 0;
      const canMipmap = isWebGL2 || (isPowerOfTwo(pixels.width) && isPowerOfTwo(pixels.height));

      entry.texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, canMipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (canMipmap) gl.generateMipmap(gl.TEXTURE_2D);

      if (typeof ImageBitmap !== "undefined" && pixels instanceof ImageBitmap) pixels.close();
    }

    function evictTextures() {
      let readyCount = [...textures.values()].filter((entry) => entry.ready).length;

      for (const [url, entry] of textures) {
        if (readyCount <= maxTextures) break;
        if (!entry.ready || entry.usedAt >= frameCount - 1) continue;
        renderer.gl.deleteTexture(entry.texture);
        textures.delete(url);
        readyCount--;
      }
    }

    function loadTexture(url) {
      const existing = textures.get(url);
      if (existing) {
        textures.delete(url);
        textures.set(url, existing);
        existing.usedAt = frameCount;
        return existing;
      }

      const entry = { texture: null, ready: false, failed: false, usedAt: frameCount };
      textures.set(url, entry);

      const source = new Image();
      source.crossOrigin = "anonymous";
      source.src = url;
      source
        .decode()
        .then(() => prepareSource(source))
        .then((pixels) => {
          if (!renderer || renderer.lost || textures.get(url) !== entry) return;
          uploadTexture(entry, pixels);
          entry.ready = true;
          evictTextures();
          if (active) startLoop();
        })
        .catch(() => {
          entry.failed = true;
        });

      return entry;
    }

    function getTexture(target, image) {
      if (!image.complete || !image.naturalWidth) return null;

      const highResSource = target.getAttribute("data-glass-lens-src");
      const highRes = highResSource ? loadTexture(highResSource) : null;
      if (highRes && highRes.ready) return highRes;

      return loadTexture(image.currentSrc || image.src);
    }

    function resolvePosition(value, free) {
      const terms = value.replace(/calc\(|\)/g, "").match(/[+-]?\s*[\d.]+(%|px)/g) || ["50%"];
      return terms.reduce((total, term) => {
        const number = parseFloat(term.replace(/\s/g, ""));
        return total + (term.endsWith("%") ? (number / 100) * free : number);
      }, 0);
    }

    function getShape(target, image) {
      if (shapes.has(target)) return shapes.get(target);

      const style = getComputedStyle(image);
      const [positionX, positionY = "50%"] = style.objectPosition.split(/\s+(?![^(]*\))/);
      const ancestors = [];
      const clips = [];

      for (let element = image.parentElement; element && element !== document.body; element = element.parentElement) {
        const elementStyle = getComputedStyle(element);
        ancestors.push(element);
        if (elementStyle.overflowX !== "visible" || elementStyle.overflowY !== "visible") clips.push(element);
        if (elementStyle.position === "fixed") break;
      }

      const shape = { image, clips, fit: style.objectFit, positionX, positionY, corner: 0 };
      const visible = getVisibleRect(shape);
      shape.backdrop = findBackground(image, null);

      shape.corner = [image, ...ancestors].reduce((corner, element) => {
        const rect = element.getBoundingClientRect();
        const matchesVisible = Math.abs(rect.width - visible.width) < 2 && Math.abs(rect.height - visible.height) < 2;
        return matchesVisible ? Math.max(corner, parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0) : corner;
      }, 0);

      shapes.set(target, shape);
      return shape;
    }

    function getVisibleRect(shape) {
      const imageRect = shape.image.getBoundingClientRect();
      let { left, top, right, bottom } = imageRect;

      shape.clips.forEach((element) => {
        const clip = element.getBoundingClientRect();
        left = Math.max(left, clip.left);
        top = Math.max(top, clip.top);
        right = Math.min(right, clip.right);
        bottom = Math.min(bottom, clip.bottom);
      });

      return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top), imageRect };
    }

    function getDrawRect(shape, imageRect) {
      const { image, fit } = shape;
      const naturalWidth = image.naturalWidth || imageRect.width;
      const naturalHeight = image.naturalHeight || imageRect.height;

      let width = imageRect.width;
      let height = imageRect.height;

      if (fit === "cover" || fit === "contain" || fit === "scale-down" || fit === "none") {
        const coverScale = Math.max(imageRect.width / naturalWidth, imageRect.height / naturalHeight);
        const containScale = Math.min(imageRect.width / naturalWidth, imageRect.height / naturalHeight);
        const scaleBy = { cover: coverScale, contain: containScale, none: 1, "scale-down": Math.min(1, containScale) }[fit];
        width = naturalWidth * scaleBy;
        height = naturalHeight * scaleBy;
      }

      return {
        x: imageRect.left + resolvePosition(shape.positionX, imageRect.width - width),
        y: imageRect.top + resolvePosition(shape.positionY, imageRect.height - height),
        width,
        height,
      };
    }

    function parseColor(value) {
      if (!colorProbe) {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        colorProbe = canvas.getContext("2d", { willReadFrequently: true });
      }

      colorProbe.clearRect(0, 0, 1, 1);
      colorProbe.fillStyle = "rgba(0, 0, 0, 0)";
      colorProbe.fillStyle = value;
      colorProbe.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = colorProbe.getImageData(0, 0, 1, 1).data;
      return [red / 255, green / 255, blue / 255, alpha / 255];
    }

    function findBackground(start, visible) {
      const colors = [];

      for (let element = start; element; element = element.parentElement) {
        const rect = element.getBoundingClientRect();
        const wrapsImage = visible && Math.abs(rect.width - visible.width) < 2 && Math.abs(rect.height - visible.height) < 2;
        if (wrapsImage) continue;

        const color = parseColor(getComputedStyle(element).backgroundColor);
        if (color[3] === 0) continue;
        colors.push(color);
        if (color[3] > 0.99) break;
      }

      return colors.reduceRight((below, color) => below.map((channel, index) => channel * (1 - color[3]) + color[index] * color[3]), [1, 1, 1]);
    }

    function findTargetAt(x, y) {
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return null;

      const stack = document.elementsFromPoint(x, y);
      const index = stack.findIndex((element) => element.closest("[data-glass-lens]"));
      if (index === -1) return null;

      const isCovered = stack.slice(0, index).some((element) => getComputedStyle(element).position === "fixed");
      return isCovered ? null : stack[index].closest("[data-glass-lens]");
    }

    function activate(target) {
      const image = getImage(target);
      if (!image) return;

      if (active && active.target === target) {
        scale.target = 1;
        startLoop();
        return;
      }

      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!prefersReducedMotion && !renderer && !rendererFailed) {
        renderer = createRenderer();
        rendererFailed = !renderer;
      }

      const isHandOff = active && !active.fallback && scale.value > 0.02;
      if (!isHandOff) shapes.clear();

      const settings = readSettings(target);
      const visible = getVisibleRect(getShape(target, image));

      active = {
        target,
        image,
        settings,
        fallback: prefersReducedMotion || !renderer || renderer.lost,
        fontSize: parseFloat(getComputedStyle(image).fontSize) || 16,
        background: findBackground(target.parentElement, visible),
        isTouch: pointer.isTouch,
      };

      if (!isHandOff) {
        Object.assign(view, settings);
        lens.x = lens.previousX = pointer.x;
        lens.y = lens.previousY = pointer.y;
        scale.value = 0;
        scale.velocity = 0;
        stretch.value = 0;
        stretch.velocity = 0;
      }

      scale.target = 1;
      startLoop();
    }

    function deactivate() {
      if (!active) return;
      scale.target = 0;
    }

    function startLoop() {
      if (frame) return;
      resizeCanvas();
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function clearCanvas() {
      if (!renderer || renderer.lost) return;
      const { gl } = renderer;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    function stopLoop() {
      cancelAnimationFrame(frame);
      frame = null;
      active = null;
      clearCanvas();
      hideFallbackLens();
    }

    function scheduleProbe() {
      if (frame || probeFrame || !visibleTargets.size) return;

      probeFrame = requestAnimationFrame(() => {
        probeFrame = null;
        if (!pointer.inside || pointer.isTouch) return;
        const target = findTargetAt(pointer.x, pointer.y);
        if (target) activate(target);
      });
    }

    function stepSpring(state, key, target, spring, deltaTime) {
      const force = (target - state[key]) * spring.stiffness - state.velocity * spring.damping;
      state.velocity += force * deltaTime;
      state[key] += state.velocity * deltaTime;
    }

    function tick(now) {
      frame = requestAnimationFrame(tick);
      frameCount++;
      const deltaTime = Math.min((now - lastTime) / 1000, 1 / 30);
      lastTime = now;

      if (!active) return stopLoop();

      const hovered = pointer.inside ? findTargetAt(pointer.x, pointer.y) : null;
      if (hovered && hovered !== active.target) activate(hovered);
      scale.target = hovered && hovered === active.target ? 1 : 0;

      const settleAmount = 1 - Math.exp(-settleSpeed * deltaTime);
      Object.keys(view).forEach((key) => {
        view[key] += (active.settings[key] - view[key]) * settleAmount;
      });

      const shape = getShape(active.target, active.image);
      const visible = getVisibleRect(shape);
      const texture = active.fallback ? null : getTexture(active.target, active.image);
      if (texture && texture.failed) active.fallback = true;

      if (active.fallback) {
        clearCanvas();
        if (scale.target === 0) return stopLoop();
        lens.x = pointer.x;
        lens.y = pointer.y;
        Object.assign(view, active.settings);
        return drawFallback(shape, visible);
      }

      hideFallbackLens();

      const hasArea = visible.width > 0 && visible.height > 0;
      const followAmount = 1 - Math.exp(-followSpeed * deltaTime);
      const followX = scale.target === 1 || !hasArea ? pointer.x : clamp(pointer.x, visible.left, visible.right);
      const followY = scale.target === 1 || !hasArea ? pointer.y : clamp(pointer.y, visible.top, visible.bottom);
      if (scale.target === 1 || hasArea) {
        lens.x += (followX - lens.x) * followAmount;
        lens.y += (followY - lens.y) * followAmount;
      }

      const velocityX = (lens.x - lens.previousX) / Math.max(deltaTime, 0.001);
      const velocityY = (lens.y - lens.previousY) / Math.max(deltaTime, 0.001);
      lens.previousX = lens.x;
      lens.previousY = lens.y;

      const speed = Math.hypot(velocityX, velocityY);
      if (speed > 40) {
        stretch.directionX = velocityX / speed;
        stretch.directionY = velocityY / speed;
      }
      const stretchTarget = Math.min(speed / 2500, 1) * stretchStrength;
      stepSpring(stretch, "value", stretchTarget, stretchSpring, deltaTime);

      if ((texture && texture.ready) || scale.value > 0.02) {
        stepSpring(scale, "value", scale.target, scale.target === 1 ? enterSpring : leaveSpring, deltaTime);
      }

      if (scale.target === 0 && scale.value < 0.005) return stopLoop();

      resizeCanvas();
      draw();
    }

    function getLensGeometry() {
      const radius = (view.size * active.fontSize) / 2;
      if (!active.isTouch) return { radius, centerX: lens.x, centerY: lens.y };

      const lift = radius + fingerClearance * active.fontSize;
      return {
        radius,
        centerX: clamp(lens.x, radius, window.innerWidth - radius),
        centerY: clamp(lens.y - lift, radius, window.innerHeight - radius),
      };
    }

    function collectLayers(reach) {
      const layers = [];

      for (const target of new Set([active.target, ...visibleTargets])) {
        if (layers.length === maxLayers) break;

        const image = getImage(target);
        if (!image) continue;

        const shape = getShape(target, image);
        const visible = getVisibleRect(shape);
        const isUnderLens = visible.width > 0 && visible.right > lens.x - reach && visible.left < lens.x + reach && visible.bottom > lens.y - reach && visible.top < lens.y + reach;
        if (!isUnderLens) continue;

        const texture = getTexture(target, image);
        if (texture && texture.ready) layers.push({ texture, visible, drawRect: getDrawRect(shape, visible.imageRect), corner: shape.corner, backdrop: shape.backdrop });
      }

      return layers;
    }

    function drawFallback(shape, visible) {
      const source = active.image.currentSrc || active.image.src;
      if (!source) return hideFallbackLens();

      const { radius, centerX, centerY } = getLensGeometry();
      const drawRect = getDrawRect(shape, visible.imageRect);
      const zoom = view.zoom;
      const highResSource = active.target.getAttribute("data-glass-lens-src");
      const sources = [highResSource, source].filter(Boolean).map((url) => `url("${url.replace(/"/g, '\\"')}")`);

      const clipTop = Math.max(0, radius + (visible.top - lens.y) * zoom);
      const clipLeft = Math.max(0, radius + (visible.left - lens.x) * zoom);
      const clipBottom = Math.max(0, radius - (visible.bottom - lens.y) * zoom);
      const clipRight = Math.max(0, radius - (visible.right - lens.x) * zoom);

      Object.assign(getFallbackLens().style, {
        display: "block",
        width: radius * 2 + "px",
        height: radius * 2 + "px",
        transform: `translate(${centerX - radius}px, ${centerY - radius}px)`,
        backgroundImage: sources.join(", "),
        backgroundSize: `${drawRect.width * zoom}px ${drawRect.height * zoom}px`,
        backgroundPosition: `${radius - (lens.x - drawRect.x) * zoom}px ${radius - (lens.y - drawRect.y) * zoom}px`,
        clipPath: `inset(${clipTop}px ${clipRight}px ${clipBottom}px ${clipLeft}px)`,
      });
    }

    function draw() {
      const { gl, uniforms, canvas } = renderer;
      if (renderer.lost) return;

      const { radius, centerX, centerY } = getLensGeometry();
      const lensScale = Math.max(scale.value, 0);
      const stretchAmount = clamp(stretch.value, -0.5, 0.6);
      const quadReach = radius * lensScale * (1 + Math.abs(stretchAmount)) * 1.4 + 4;
      const sampleReach = (radius * lensScale * (1 + Math.abs(stretchAmount)) * (1 + aberration)) / (view.zoom * (1 - view.distortion)) + 2;
      const layers = collectLayers(sampleReach);

      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!layers.length || !canvas.clientWidth) return;

      const slots = [0, 1, 2, 3].map((index) => layers[index] || layers[0]);
      slots.forEach((layer, index) => {
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, layer.texture.texture);
      });

      gl.uniform1iv(uniforms.uTextures, [0, 1, 2, 3]);
      gl.uniform4fv(uniforms.uImageRects, slots.flatMap((layer) => [layer.visible.left, layer.visible.top, layer.visible.width, layer.visible.height]));
      gl.uniform4fv(uniforms.uDrawRects, slots.flatMap((layer) => [layer.drawRect.x, layer.drawRect.y, layer.drawRect.width, layer.drawRect.height]));
      gl.uniform1fv(uniforms.uCorners, slots.map((layer) => layer.corner));
      gl.uniform3fv(uniforms.uBackdrops, slots.flatMap((layer) => layer.backdrop));

      gl.uniform1f(uniforms.uLayerCount, layers.length);
      gl.uniform4f(uniforms.uQuad, centerX - quadReach, centerY - quadReach, quadReach * 2, quadReach * 2);
      gl.uniform2f(uniforms.uViewport, canvas.clientWidth, canvas.clientHeight);
      gl.uniform2f(uniforms.uCenter, centerX, centerY);
      gl.uniform2f(uniforms.uSource, lens.x, lens.y);
      gl.uniform1f(uniforms.uRadius, radius);
      gl.uniform1f(uniforms.uScale, lensScale);
      gl.uniform2f(uniforms.uStretchDirection, stretch.directionX, stretch.directionY);
      gl.uniform1f(uniforms.uStretch, stretchAmount);
      gl.uniform1f(uniforms.uZoom, view.zoom);
      gl.uniform1f(uniforms.uDistortion, view.distortion);
      gl.uniform1f(uniforms.uAberration, aberration);
      gl.uniform1f(uniforms.uHighlight, highlight);
      gl.uniform1f(uniforms.uRim, rimWidth);
      gl.uniform3f(uniforms.uRing, 0.278, 0.184, 0.098); // dark brown #472F19
      gl.uniform1f(uniforms.uInnerShadow, innerShadow);
      gl.uniform1f(uniforms.uDropShadow, dropShadow);
      gl.uniform2f(uniforms.uLight, lightDirection[0], lightDirection[1]);
      gl.uniform3f(uniforms.uBackground, active.background[0], active.background[1], active.background[2]);
      gl.uniform1f(uniforms.uPixelRatio, gl.drawingBufferWidth / canvas.clientWidth);
      gl.uniform1f(uniforms.uCanvasHeight, gl.drawingBufferHeight);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    const intersection = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visibleTargets.add(entry.target);
        else visibleTargets.delete(entry.target);
      });
    });

    function watchTargets(node) {
      if (node.nodeType !== 1) return;
      if (node.matches("[data-glass-lens]")) intersection.observe(node);
      node.querySelectorAll("[data-glass-lens]").forEach((target) => intersection.observe(target));
    }

    function unwatchTargets(node) {
      if (node.nodeType !== 1) return;
      [node, ...node.querySelectorAll("[data-glass-lens]")].forEach((target) => {
        intersection.unobserve(target);
        visibleTargets.delete(target);
      });
    }

    watchTargets(document.documentElement);

    new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.type === "attributes") {
          if (record.target.hasAttribute("data-glass-lens")) watchTargets(record.target);
          else unwatchTargets(record.target);
          return;
        }
        record.removedNodes.forEach(unwatchTargets);
        record.addedNodes.forEach(watchTargets);
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-glass-lens"] });

    function preventScrollWhileHolding(event) {
      if (touch.holding) event.preventDefault();
    }

    function swallowNextClick() {
      const swallow = (event) => {
        event.preventDefault();
        event.stopPropagation();
      };
      document.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 500);
    }

    function resetTouch() {
      clearTimeout(touch.timer);
      if (touch.element) {
        touch.element.removeEventListener("touchmove", preventScrollWhileHolding);
        touch.element.style.webkitTouchCallout = touch.callout;
      }
      touch.id = null;
      touch.timer = null;
      touch.target = null;
      touch.element = null;
      touch.holding = false;
    }

    document.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") {
        if (event.pointerId !== touch.id) return;

        if (touch.holding) {
          pointer.x = event.clientX;
          pointer.y = event.clientY;
        } else if (Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) > holdTolerance) {
          resetTouch();
        }
        return;
      }

      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
      pointer.isTouch = false;
      scheduleProbe();
    }, { passive: true });

    document.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch" || touch.id !== null) return;
      const target = findTargetAt(event.clientX, event.clientY);
      if (!target) return;

      touch.id = event.pointerId;
      touch.startX = event.clientX;
      touch.startY = event.clientY;
      touch.target = target;
      touch.element = event.target;
      touch.callout = event.target.style.webkitTouchCallout || "";
      event.target.style.webkitTouchCallout = "none";
      event.target.addEventListener("touchmove", preventScrollWhileHolding, { passive: false });

      touch.timer = setTimeout(() => {
        touch.holding = true;
        pointer.x = touch.startX;
        pointer.y = touch.startY;
        pointer.inside = true;
        pointer.isTouch = true;
        activate(touch.target);
      }, holdDelay);
    });

    ["pointerup", "pointercancel"].forEach((type) => {
      document.addEventListener(type, (event) => {
        if (event.pointerId !== touch.id) return;
        if (touch.holding) {
          pointer.inside = false;
          deactivate();
          if (type === "pointerup") swallowNextClick();
        }
        resetTouch();
      });
    });

    document.addEventListener("contextmenu", (event) => {
      if (touch.id !== null) event.preventDefault();
    });

    document.addEventListener("pointerout", (event) => {
      if (event.pointerType === "touch") return;
      if (event.relatedTarget && event.relatedTarget.tagName !== "IFRAME") return;
      pointer.inside = false;
      deactivate();
    });

    window.addEventListener("scroll", scheduleProbe, { passive: true, capture: true });
    window.addEventListener("resize", resizeCanvas);
  }

  /* ------------------------------------------------------------------ *
   * Sharper photos: Webflow's srcset 'sizes' assumes the image is shown at its own
   * aspect ratio, so photos cropped with object-fit: cover (portrait frames, heroes)
   * got a variant that is far too small. Here every image asks for the width it
   * really needs: max(frame width, frame height x aspect ratio), plus parallax overscan.
   * ------------------------------------------------------------------ */
  function imageSizes() {
    var imgs = $$('img[srcset]');
    if (!imgs.length) return;
    var fix = function (img) {
      var r = img.getBoundingClientRect();
      if (!r.width || !img.naturalWidth || !img.naturalHeight) return;
      var need = r.width;
      if (getComputedStyle(img).objectFit === 'cover') need = Math.max(r.width, r.height * img.naturalWidth / img.naturalHeight);
      if (img.closest('[data-parallax]')) need *= 1.15;
      var v = Math.ceil(need) + 'px';
      if (img.getAttribute('sizes') !== v) img.setAttribute('sizes', v);
    };
    imgs.forEach(function (img) {
      if (img.complete) fix(img);
      img.addEventListener('load', function () { fix(img); });
    });
    var t;
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { imgs.forEach(fix); }, 300); });
  }

  /* ------------------------------------------------------------------ *
   * Refresh ScrollTrigger once fonts and late images have settled
   * ------------------------------------------------------------------ */
  function refreshAfterLoad() {
    if (!window.ScrollTrigger) return;
    var refresh = function () { ScrollTrigger.refresh(); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    window.addEventListener('load', refresh);
  }

  function init() {
    if (isDesigner()) { html.classList.remove('lg-reveal'); return; }
    if (hasGsap() && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
    safe('layoutOptions', layoutOptions);
    safe('agenda', agenda);
    safe('jobs', jobs);
    safe('smoothScroll', smoothScroll);
    safe('navigation', navigation);
    safe('seasons', seasons);
    safe('sliders', sliders);
    safe('accordions', accordions);
    safe('floorplans', floorplans);
    safe('timeline', timeline);
    safe('showcase', showcase);
    safe('toc', toc);
    safe('prefill', prefill);
    safe('gotable', gotable);
    safe('videoLightbox', videoLightbox);
    safe('splitHeadings', splitHeadings);
    safe('reveal', reveal);
    safe('parallax', parallax);
    safe('imageSizes', imageSizes);
    safe('glassLens', glassLens);
    safe('refreshAfterLoad', refreshAfterLoad);
    html.classList.remove('lg-reveal');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
