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
    function close() {
      if (!isOpen) return;
      isOpen = false;
      var done = function () {
        root.hidden = true; root.className = 'lg-modal';
        if (onClose) onClose(body); onClose = null;
        startScroll();
        if (lastFocus) lastFocus.focus({ preventScroll: true });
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
    document.addEventListener('keydown', function (e) { if (isOpen && e.key === 'Escape') close(); });
    modal = { open: open, close: close, body: body };
    return modal;
  }

  /* ------------------------------------------------------------------ *
   * GoTable reservations — the same floating widget as on the current
   * landgoedgroenendaal.nl (restaurant 130125, layout floating, theme 320,
   * bottom-right). Every link to /reserveren (or [data-gotable]) expands it.
   * Loaded after the page is idle (or on first hover/click of a reserve link).
   * <html data-gotable-id="…">           other restaurant id
   * <html data-gotable-autoexpand="true"> let GoTable open it by itself on desktop
   * Fallback when GoTable doesn't answer: inline widget in our own modal.
   * ------------------------------------------------------------------ */
  function gotable() {
    var sel = '[data-gotable], a[href$="/reserveren"], a[href*="/reserveren?"], a[href*="/reserveren#"]';
    var id = html.getAttribute('data-gotable-id') || '130125';
    var autoExpand = html.getAttribute('data-gotable-autoexpand') === 'true';
    var src = 'https://gotable.app/restaurants/' + id + '/reservations/new.js?locale=nl&layout=floating&variant=themed/320&position=bottom-right';
    var loaded = false, failed = false, userAt = 0, quietUntil = 0;

    function widget() {
      var w = document.querySelector('.reservation-widget-wrapper-floating');
      return w && w.reservationWidget ? { el: w, api: w.reservationWidget } : null;
    }
    function isReady(w) { return w && w.api.embedHeight !== undefined; }
    function unquiet() { html.classList.remove('lg-gt-quiet'); }

    function load() {
      if (loaded) return;
      loaded = true;
      if (!autoExpand) {
        // GoTable opens itself on wide screens: keep it hidden and collapsed until someone asks for it
        html.classList.add('lg-gt-quiet');
        quietUntil = Date.now() + 8000;
        if (window.MutationObserver) {
          // switch off GoTable's own auto-expand on the floating.js tag that new.js injects
          var mo = new MutationObserver(function (muts) {
            muts.forEach(function (m) {
              Array.prototype.forEach.call(m.addedNodes, function (n) {
                if (n.tagName === 'SCRIPT' && /\/widget\/[^/]+\/floating\.js/.test(n.src || '')) { n.setAttribute('data-auto-expand', 'false'); mo.disconnect(); }
              });
            });
          });
          mo.observe(document.documentElement, { childList: true, subtree: true });
        }
        // GoTable may open itself again later (resize, its own timers): only a click by the
        // visitor may open it. A click on GoTable's own launcher moves focus into its iframe.
        document.addEventListener('pointerdown', function (e) {
          if (e.target.closest && e.target.closest('.reservation-widget-wrapper')) userAt = Date.now();
        }, true);
        window.addEventListener('blur', function () {
          setTimeout(function () {
            var a = document.activeElement;
            if (a && a.tagName === 'IFRAME' && a.closest('.reservation-widget-wrapper')) userAt = Date.now();
          }, 0);
        });
        document.addEventListener('reservation-widget-expanded', function () {
          if (Date.now() - userAt < 3000) return;
          var w = widget(); if (w) w.api.collapse();
        });
        document.addEventListener('reservation-widget-collapsed', function () {
          if (!userAt || Date.now() - userAt > 3000) { quietUntil = 0; unquiet(); }
        });
        setTimeout(unquiet, 8000);
      }
      var s = document.createElement('script');
      s.id = 'gotable-widget';
      s.src = src; // same embed as the current site
      s.async = true;
      s.onerror = function () { failed = true; unquiet(); };
      document.body.appendChild(s);
      (function settle(n) {
        var w = widget();
        if (isReady(w)) {
          // accessible name for the widget iframe (Lighthouse frame-title)
          Array.prototype.forEach.call(document.querySelectorAll('iframe[id^="iframe_gotable"]:not([title]), .reservation-widget-wrapper iframe:not([title])'), function (f) { f.setAttribute('title', 'Reserveer een tafel bij Landgoed Groenendaal'); });
          setTimeout(function () {
            if (Date.now() - userAt < 3000) return;
            if (w.el.classList.contains('reservation-widget-floating-expanded')) w.api.collapse(); else unquiet();
          }, 400);
          return;
        }
        if (n < 150) setTimeout(function () { settle(n + 1); }, 100);
      })(0);
    }

    function open(link) {
      userAt = Date.now();
      load();
      var tries = 0, retried = false;
      (function wait() {
        var w = widget();
        if (isReady(w)) {
          unquiet();
          w.api.expand();
          setTimeout(function () {
            if (!retried && !w.el.classList.contains('reservation-widget-floating-expanded')) { retried = true; userAt = Date.now(); w.api.expand(); }
          }, 1200);
          return;
        }
        if (failed || ++tries > 80) { unquiet(); fallback(link); return; }
        setTimeout(wait, 100);
      })();
    }

    var holder = null;
    function fallback() {
      getModal().open('reserve', function (body) {
        if (holder) { body.appendChild(holder); return; }
        holder = document.createElement('div');
        holder.className = 'lg-modal_widget';
        holder.innerHTML = '<p class="lg-modal_loading">Reserveringen laden…</p>';
        body.appendChild(holder);
        var s = document.createElement('script');
        s.src = 'https://gotable.app/widget/' + id + '/inline.js';
        s.async = true;
        s.onload = function () { var l = holder.querySelector('.lg-modal_loading'); if (l) l.remove(); };
        s.onerror = function () { holder.innerHTML = '<p class="lg-modal_loading">Het reserveringssysteem laadt niet. Bel ons op 023 528 15 55.</p>'; };
        holder.appendChild(s);
      }, function (body) {
        if (holder && holder.parentNode === body) body.removeChild(holder);
      });
    }

    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest(sel);
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      // reserving from the open menu: close the menu first so the widget sits over the page
      if (html.classList.contains('lg-menu-open')) document.dispatchEvent(new CustomEvent('lg:menu-close'));
      open(a);
    });
    ['pointerover', 'focusin'].forEach(function (t) {
      document.addEventListener(t, function (e) { if (e.target.closest && e.target.closest(sel)) load(); }, { passive: true });
    });
    var idle = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(load, { timeout: 4000 }); };
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });

    // keep the closed launcher out of the way: hidden while the menu is open, while the footer
    // (address, phone, links) is on screen and whenever a link, button or form field sits under it.
    // On phones the launcher is not used at all (CSS); the compact button in the navbar opens the widget.
    // Once someone opens the widget it always shows.
    var footerOn = false, ticking = false;
    var underLauncher = function () {
      var w = document.querySelector('.reservation-widget-wrapper-floating.reservation-widget-floating-collapsed');
      if (!w) return false;
      var r = w.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      for (var x = r.left + 4; x < r.right; x += 28) {
        for (var y = r.top + 4; y < r.bottom; y += 18) {
          var els = document.elementsFromPoint(x, y);
          for (var i = 0; i < els.length; i++) {
            var el = els[i];
            if (w.contains(el)) continue;
            if (el.closest('.w-webflow-badge')) break;
            if (el.closest('a, button, input, select, textarea, label, [role="button"]')) return true;
            break;
          }
        }
      }
      return false;
    };
    var syncHide = function () {
      ticking = false;
      var hide = footerOn || html.classList.contains('lg-menu-open') || underLauncher();
      if (html.classList.contains('lg-gt-hide') !== hide) html.classList.toggle('lg-gt-hide', hide);
    };
    var queue = function () { if (!ticking) { ticking = true; requestAnimationFrame(syncHide); } };
    var menuWas = false;
    if (window.MutationObserver) new MutationObserver(function () {
      // only react to the menu opening or closing, not to our own toggle
      var m = html.classList.contains('lg-menu-open');
      if (m !== menuWas) { menuWas = m; queue(); }
    }).observe(html, { attributes: true, attributeFilter: ['class'] });
    var foot = document.querySelector('.footer_component, footer');
    if (foot && window.IntersectionObserver) {
      new IntersectionObserver(function (en) { footerOn = en[0].isIntersecting; queue(); }, { rootMargin: '0px 0px -40px 0px' }).observe(foot);
    }
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    document.addEventListener('reservation-widget-collapsed', function () { setTimeout(queue, 50); });
    setInterval(queue, 1500); // sliders and reveals move content without scrolling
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
   * Desktop: the years step down to the right and a curved gold line draws from dot to dot while
   * the section scrolls past (no pinning);
   * every dot lights up as the line reaches it, the year counts up from the previous one
   * and a large year in the background follows along. Tablet/phone: vertical line that
   * fills while scrolling, each moment lights up as it passes.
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
      var countUp = function (d, i, tl, at) {
        var prev = i > 0 ? data[i - 1].last : null;
        if (!d.single || prev === null || !d.year) return;
        var o = { v: prev };
        tl.fromTo(o, { v: prev }, { v: d.last, duration: 0.5, ease: 'power2.out', immediateRender: false, onUpdate: function () { d.year.textContent = this.progress() > 0 ? Math.round(o.v) : d.label; }, onReverseComplete: function () { d.year.textContent = d.label; } }, at);
      };
      var lightUp = function (d, tl, at) {
        tl.fromTo(d.dot, { scale: 1, backgroundColor: '#F2EDE4', boxShadow: 'inset 0 0 0 1px rgba(71,47,25,0.35)' }, { scale: 1.9, backgroundColor: '#B8995A', boxShadow: 'inset 0 0 0 1px rgba(184,153,90,1)', duration: 0.18, ease: 'back.out(3)' }, at)
          .to(d.dot, { scale: 1, duration: 0.25, ease: 'power2.out' }, at + 0.2)
          .fromTo(d.year, { yPercent: 45, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.35, ease: 'power3.out' }, at)
          .fromTo(d.text, { y: '0.75em', autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: 'power3.out' }, at + 0.08);
      };
      var setGhost = function (i) {
        var d = data[Math.max(0, i)];
        var txt = d.last ? String(d.last) : d.label;
        if (ghost.textContent !== txt) { ghost.textContent = txt; gsap.fromTo(ghost, { autoAlpha: 0, yPercent: 8 }, { autoAlpha: 1, yPercent: 0, duration: 0.6, ease: 'expo.out', overwrite: true }); }
      };
      var mm = gsap.matchMedia();
      mm.add('(min-width: 992px)', function () {
        // the years step down to the right; a curved line runs from dot to dot and draws along with scrolling
        list.classList.add('is-row', 'is-stair');
        var STEP = 3.25; // em per step down
        data.forEach(function (d, i) { d.el.style.marginTop = (i * STEP) + 'em'; });
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'timeline_svg'); svg.setAttribute('aria-hidden', 'true');
        var base = document.createElementNS(NS, 'path'); base.setAttribute('class', 'timeline_path is-base');
        var line = document.createElementNS(NS, 'path'); line.setAttribute('class', 'timeline_path is-fill');
        svg.appendChild(base); svg.appendChild(line); list.appendChild(svg);
        var frac = [], L = 1;
        function build() {
          var lr = list.getBoundingClientRect();
          svg.setAttribute('width', lr.width); svg.setAttribute('height', lr.height);
          svg.setAttribute('viewBox', '0 0 ' + lr.width + ' ' + lr.height);
          var pts = data.map(function (d) { var r = d.dot.getBoundingClientRect(); return [r.left + r.width / 2 - lr.left, r.top + r.height / 2 - lr.top]; });
          var last = pts[pts.length - 1], dy = pts[1][1] - pts[0][1];
          pts.push([lr.width, last[1] + dy * 0.7]); // the line runs on past the last year
          var d = 'M' + pts[0][0] + ',' + pts[0][1], tmp = document.createElementNS(NS, 'path'), lens = [0];
          svg.appendChild(tmp);
          for (var i = 1; i < pts.length; i++) {
            // run along the top of a year, then curve down just before the next dot (never through the text)
            var p0 = pts[i - 1], p1 = pts[i], dx = p1[0] - p0[0];
            d += ' C' + (p0[0] + dx * 0.72) + ',' + p0[1] + ' ' + (p1[0] - dx * 0.1) + ',' + p1[1] + ' ' + p1[0] + ',' + p1[1];
            tmp.setAttribute('d', d); lens.push(tmp.getTotalLength());
          }
          svg.removeChild(tmp);
          base.setAttribute('d', d); line.setAttribute('d', d);
          L = lens[lens.length - 1] || 1;
          frac = lens.map(function (x) { return x / L; });
          line.style.strokeDasharray = L + ' ' + L;
        }
        build();
        // the line follows the scroll position; each year plays its own short animation once the line reaches it
        var tl = gsap.fromTo(line, { strokeDashoffset: function () { return L; } }, { strokeDashoffset: 0, ease: 'none', paused: true });
        var lit = data.map(function (d, i) {
          var t = gsap.timeline({ paused: true });
          if (i === 0) t.fromTo(d.dot, { backgroundColor: '#F2EDE4' }, { backgroundColor: '#B8995A', duration: 0.3 });
          else { lightUp(d, t, 0); countUp(d, i, t, 0); }
          return { t: t, on: false };
        });
        data.forEach(function (d, i) { if (i > 0) gsap.set([d.year, d.text], { autoAlpha: 0 }); });
        var reach = function (p) {
          var idx = 0;
          lit.forEach(function (x, i) {
            var on = p >= frac[i] - 0.015;
            if (on) idx = i;
            if (on !== x.on) { x.on = on; if (on) x.t.timeScale(1).play(); else { x.t.timeScale(2).reverse(); if (data[i].year && i > 0) setTimeout(function () { if (!x.on) data[i].year.textContent = data[i].label; }, 450); } }
          });
          setGhost(idx);
        };
        var drawn = { p: 0 };
        var st = ScrollTrigger.create({
          trigger: list, start: 'top 85%', end: 'bottom 20%',
          invalidateOnRefresh: true, onRefreshInit: build,
          onUpdate: function (self) {
            gsap.to(drawn, { p: self.progress, duration: 0.9, ease: 'power2.out', overwrite: true, onUpdate: function () { tl.progress(drawn.p); reach(drawn.p); } });
          }
        });
        drawn.p = st.progress; tl.progress(drawn.p); reach(drawn.p);
        return function () {
          st.kill(); tl.kill(); lit.forEach(function (x) { x.t.kill(); });
          list.classList.remove('is-row', 'is-stair'); svg.remove();
          data.forEach(function (d) { d.el.style.marginTop = ''; if (d.year) d.year.textContent = d.label; });
          gsap.set(data.map(function (d) { return [d.dot, d.year, d.text]; }).flat(), { clearProps: 'all' });
        };
      });
      mm.add('(max-width: 991px)', function () {
        list.classList.add('is-col');
        var tw = gsap.fromTo(fill, { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: list, start: 'top 70%', end: 'bottom 60%', scrub: 0.6 } });
        var sts = data.map(function (d, i) {
          var tl = gsap.timeline({ paused: true });
          lightUp(d, tl, 0); countUp(d, i, tl, 0);
          return ScrollTrigger.create({ trigger: d.el, start: 'top 68%', onEnter: function () { tl.play(); setGhost(i); }, onLeaveBack: function () { tl.reverse(); setGhost(i - 1); } });
        });
        gsap.set(data.map(function (d) { return [d.year, d.text]; }).flat(), { autoAlpha: 0 });
        return function () { tw.scrollTrigger && tw.scrollTrigger.kill(); tw.kill(); sts.forEach(function (x) { x.kill(); }); list.classList.remove('is-col'); };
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
    safe('refreshAfterLoad', refreshAfterLoad);
    html.classList.remove('lg-reveal');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
