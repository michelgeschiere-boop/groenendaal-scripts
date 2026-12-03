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
   * Home intro: the logo draws in centre screen, slides up out of view, the
   * brown panel lifts off the hero, then the header and hero content come in.
   * Only on the homepage and once per visit: the site head sets html.lg-loader
   * (and a plain brown cover) before first paint when sessionStorage has no
   * 'lg-intro-seen'. Never in the Designer (head code does not run there).
   * ------------------------------------------------------------------ */
  function intro() {
    if (!html.classList.contains('lg-loader')) return;
    var src = document.querySelector('[data-nav] .navbar_logo svg');
    try { sessionStorage.setItem('lg-intro-seen', '1'); } catch (e) { /* private mode: show every time */ }
    if (!src || !hasGsap() || reduceMotion) { html.classList.remove('lg-loader'); return; }

    var el = document.createElement('div');
    el.className = 'lg-loader';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="lg-loader_mask"><div class="lg-loader_logo"></div></div>';
    var logo = el.querySelector('.lg-loader_logo');
    logo.appendChild(src.cloneNode(true));
    document.body.appendChild(el);
    html.classList.remove('lg-loader'); // the head cover goes, the real panel sits on top now
    if (lenis) lenis.stop();

    var lift = 1.3;                                   // panel starts to lift
    introUntil = performance.now() + (lift + 0.45) * 1000; // hero content starts while the panel is still moving
    var tl = gsap.timeline({ onComplete: function () { el.remove(); if (lenis) lenis.start(); } });
    tl.fromTo(logo, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'expo.inOut' }, 0.1)
      .fromTo(logo, { yPercent: 40 }, { yPercent: 0, duration: 1.1, ease: 'expo.out' }, 0.1)
      .to(logo, { yPercent: -130, duration: 0.55, ease: 'expo.in' }, lift - 0.45)
      .to(el, { yPercent: -100, duration: 1.1, ease: 'expo.inOut' }, lift);
    var heroImg = document.querySelector('.hero_component img');
    if (heroImg) tl.from(heroImg, { scale: 1.15, duration: 2, ease: 'expo.out', clearProps: 'transform' }, lift + 0.15);
    var nav = document.querySelector('[data-nav]');
    if (nav) tl.from(nav, { yPercent: -100, autoAlpha: 0, duration: 1.2, ease: 'expo.out', clearProps: 'transform,opacity,visibility' }, lift + 0.55);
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
          if (visual) tl.fromTo(visual, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2 }, 0.3)
            .fromTo(visual.querySelectorAll('img'), { scale: 1.12 }, { scale: 1, duration: 1.6, ease: 'expo.out' }, 0.45);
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
          pin = ScrollTrigger.create({
            trigger: slider,
            // short sections pin in the middle of the screen, tall ones at the top
            start: function () { return slider.offsetHeight < window.innerHeight ? 'center center' : 'top top'; },
            end: function () { return '+=' + maxLeft(); },
            pin: true,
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
        var hasItem = !items.length || items.some(function (it) { return it.getAttribute('data-room-item') === key; });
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
  }

  /* ------------------------------------------------------------------ *
   * GoTable: load the reservation widget only when someone clicks
   * <a data-gotable href="https://…fallback booking page…">
   * The widget script URL goes in data-gotable-src on <html> (site head) or on the link.
   * ------------------------------------------------------------------ */
  function gotable() {
    var links = $$('[data-gotable]');
    if (!links.length) return;
    var loading = null;
    function load(src) {
      if (loading) return loading;
      loading = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = src; s.async = true;
        s.onload = resolve; s.onerror = reject;
        document.body.appendChild(s);
      });
      return loading;
    }
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var src = a.getAttribute('data-gotable-src') || html.getAttribute('data-gotable-src');
        var open = window.GoTable && typeof window.GoTable.open === 'function';
        if (!src && !open) return; // no widget configured: follow the link (booking page)
        e.preventDefault();
        var go = function () {
          if (window.GoTable && typeof window.GoTable.open === 'function') window.GoTable.open();
          else window.open(a.href, a.target || '_self');
        };
        if (open) go(); else load(src).then(go, function () { window.open(a.href, '_self'); });
      });
    });
  }

  /* ------------------------------------------------------------------ *
   * Wedding moments — showcase slider
   * [data-showcase-slider]
   *   [data-showcase-slider-list]                       infinite loop track (CMS list)
   *     [data-showcase-slider-item]                     one moment (CMS item)
   *       [data-showcase-slider-frame]                  cover image wrapper (click target)
   *       [data-showcase-slider-title] [data-showcase-slider-subtitle]
   *       [data-showcase-slider-gallery] > img          moment photos (multi-image field), hidden
   *       [data-showcase-slider-details]                optional extra text for the details slot, hidden
   *   [data-showcase-slider-bar]                        hint bar under the loop
   *   [data-showcase-slider-viewer]                     opened state (hidden until a moment is clicked)
   *     [data-showcase-slider-viewer-track]             filled with the moment's photos
   *     [data-showcase-slider-current]  [data-showcase-slider-close]  [data-showcase-slider-prev]  [data-showcase-slider-next]
   *     [data-showcase-slider-slot="details"]           filled with the moment's details
   * Drag, wheel/trackpad and page scroll move the loop; click opens a moment; Esc closes.
   * ------------------------------------------------------------------ */
  function showcase() {
    if (!hasGsap()) return;
    $$('[data-showcase-slider]').forEach(function (root) {
      var list = root.querySelector('[data-showcase-slider-list]');
      var viewer = root.querySelector('[data-showcase-slider-viewer]');
      if (!list) return;
      var originals = $$('[data-showcase-slider-item]', list);
      if (!originals.length) return;
      // the CMS wrapper (.w-dyn-items) is the moving track when present
      var track = list.querySelector('.w-dyn-items') || list;
      var itemsHost = function (el) { return el.closest('.w-dyn-item') || el; };

      // clone the set until it is at least 2× the viewport wide → seamless wrap
      var hosts = originals.map(itemsHost);
      var setWidth = function () {
        var first = hosts[0].getBoundingClientRect();
        var last = hosts[hosts.length - 1].getBoundingClientRect();
        var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
        return last.right - first.left + gap;
      };
      var w = setWidth();
      if (w <= 0) return;
      var copies = Math.max(1, Math.ceil((window.innerWidth * 2) / w));
      for (var c = 0; c < copies; c++) {
        hosts.forEach(function (h) {
          var clone = h.cloneNode(true);
          clone.setAttribute('aria-hidden', 'true');
          $$('a, button, [tabindex]', clone).forEach(function (f) { f.setAttribute('tabindex', '-1'); });
          track.appendChild(clone);
        });
      }
      track.style.willChange = 'transform';
      var x = 0, velocity = reduceMotion ? 0 : -0.35, target = velocity, isOpen = false;
      var wrap = function (v) { w = w || setWidth(); return gsap.utils.wrap(-w, 0, v); };
      var setX = gsap.quickSetter(track, 'x', 'px');

      // drift + inertia
      var dragging = false, lastX = 0, dragVel = 0, movedPx = 0;
      gsap.ticker.add(function () {
        if (isOpen) return;
        if (!dragging) { velocity += (target - velocity) * 0.06; x += velocity; }
        x = wrap(x);
        setX(x);
      });
      window.addEventListener('resize', function () { w = setWidth(); });

      // pointer drag
      list.addEventListener('pointerdown', function (e) {
        if (isOpen) return;
        dragging = true; movedPx = 0; lastX = e.clientX; dragVel = 0;
        list.classList.add('is-dragging');
      });
      window.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var dx = e.clientX - lastX; lastX = e.clientX;
        movedPx += Math.abs(dx); dragVel = dx; x += dx;
      });
      window.addEventListener('pointerup', function () {
        if (!dragging) return;
        dragging = false; list.classList.remove('is-dragging');
        velocity = dragVel; // fling, eases back to drift
      });
      list.addEventListener('dragstart', function (e) { e.preventDefault(); });
      // horizontal wheel / trackpad over the loop
      list.addEventListener('wheel', function (e) {
        if (isOpen || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
        e.preventDefault(); velocity = -e.deltaX * 0.35;
      }, { passive: false });
      // page scroll nudges the loop
      if (window.ScrollTrigger && !reduceMotion) {
        ScrollTrigger.create({
          trigger: root, start: 'top bottom', end: 'bottom top',
          onUpdate: function (self) { if (!dragging && !isOpen) velocity = gsap.utils.clamp(-18, 18, -self.getVelocity() / 140) + target; }
        });
      }

      if (!viewer) return;
      var vTrack = viewer.querySelector('[data-showcase-slider-viewer-track]');
      var current = viewer.querySelector('[data-showcase-slider-current]');
      var detailsSlot = viewer.querySelector('[data-showcase-slider-slot="details"]');
      var prevBtn = viewer.querySelector('[data-showcase-slider-prev]');
      var nextBtn = viewer.querySelector('[data-showcase-slider-next]');
      var closeBtn = viewer.querySelector('[data-showcase-slider-close]');
      var index = 0, slides = [], openedFrom = null;
      viewer.hidden = true;

      function goTo(i, animate) {
        if (!slides.length) return;
        index = gsap.utils.clamp(0, slides.length - 1, i);
        var offset = slides[index].offsetLeft - slides[0].offsetLeft;
        gsap.to(vTrack, { x: -offset, duration: animate && !reduceMotion ? 0.9 : 0, ease: 'expo.out' });
        if (prevBtn) { prevBtn.classList.toggle('is-disabled', index === 0); prevBtn.setAttribute('aria-disabled', index === 0 ? 'true' : 'false'); }
        if (nextBtn) { var end = index === slides.length - 1; nextBtn.classList.toggle('is-disabled', end); nextBtn.setAttribute('aria-disabled', end ? 'true' : 'false'); }
      }

      function open(item, frame) {
        if (isOpen || !vTrack) return;
        isOpen = true; openedFrom = frame;
        var title = item.querySelector('[data-showcase-slider-title]');
        if (current && title) current.textContent = title.textContent.trim();
        if (detailsSlot) {
          var det = item.querySelector('[data-showcase-slider-details]');
          detailsSlot.innerHTML = det ? det.innerHTML : '';
        }
        // slides: cover first, then the gallery
        vTrack.innerHTML = '';
        var cover = frame.querySelector('img');
        var imgs = (cover ? [cover] : []).concat($$('[data-showcase-slider-gallery] img', item));
        var seen = {};
        imgs.forEach(function (img) {
          var src = img.currentSrc || img.src;
          if (!src || seen[src]) return; seen[src] = true;
          var slide = document.createElement('div');
          slide.className = 'showcase_slide';
          var clone = img.cloneNode(true);
          clone.removeAttribute('loading'); clone.removeAttribute('srcset'); clone.removeAttribute('sizes');
          clone.src = src; clone.draggable = false;
          slide.appendChild(clone);
          vTrack.appendChild(slide);
        });
        slides = $$('.showcase_slide', vTrack);
        viewer.hidden = false;
        root.setAttribute('data-showcase-slider-state', 'open');
        goTo(0, false);

        if (reduceMotion) { if (closeBtn) closeBtn.focus({ preventScroll: true }); return; }
        // grow the clicked cover into the first slide (×1.4 as in the design), slide the rest away
        var from = frame.getBoundingClientRect();
        var to = slides[0].getBoundingClientRect();
        var others = $$('[data-showcase-slider-item]', track).filter(function (el) { return !el.contains(frame); });
        var bar = root.querySelector('[data-showcase-slider-bar]');
        var chrome = $$('[data-showcase-slider-close], [data-showcase-slider-current], [data-showcase-slider-prev], [data-showcase-slider-next], [data-showcase-slider-slot]', viewer);
        var tl = gsap.timeline({ defaults: { ease: 'expo.inOut' } });
        if (others.length) tl.to(others, { autoAlpha: 0, x: function (i, el) { return el.getBoundingClientRect().left < from.left ? '-30vw' : '30vw'; }, duration: 0.8 }, 0);
        if (bar) tl.to(bar, { autoAlpha: 0, duration: 0.4 }, 0);
        if (slides.length) tl.fromTo(slides[0], { x: from.left - to.left, y: from.top - to.top, scale: from.width / to.width, transformOrigin: '0 0' }, { x: 0, y: 0, scale: 1, duration: 1 }, 0);
        if (slides.length > 1) tl.from(slides.slice(1), { x: '40vw', autoAlpha: 0, stagger: 0.06, duration: 1 }, 0.15);
        if (chrome.length) tl.from(chrome, { autoAlpha: 0, y: '0.5em', stagger: 0.04, duration: 0.6, ease: 'expo.out' }, 0.5);
        tl.add(function () { list.style.visibility = 'hidden'; if (closeBtn) closeBtn.focus({ preventScroll: true }); });
      }

      function close() {
        if (!isOpen) return;
        var finish = function () {
          viewer.hidden = true;
          root.setAttribute('data-showcase-slider-state', 'closed');
          list.style.visibility = '';
          var reset = $$('[data-showcase-slider-item], [data-showcase-slider-bar]', root).filter(function (el) { return !viewer.contains(el); });
          if (reset.length) gsap.set(reset, { clearProps: 'opacity,visibility,transform' });
          vTrack.innerHTML = ''; slides = [];
          isOpen = false;
          if (openedFrom) openedFrom.focus({ preventScroll: true });
        };
        if (reduceMotion) { finish(); return; }
        gsap.to(viewer, { autoAlpha: 0, duration: 0.35, ease: 'power2.in', onComplete: function () { gsap.set(viewer, { clearProps: 'opacity,visibility' }); finish(); } });
      }

      $$('[data-showcase-slider-item]', track).forEach(function (item) {
        var frame = item.querySelector('[data-showcase-slider-frame]');
        if (!frame || item.closest('[aria-hidden="true"]')) {
          // clones: open the matching original
          if (frame) frame.addEventListener('click', function (e) {
            if (movedPx > 6) return;
            e.preventDefault();
            var idx = $$('[data-showcase-slider-item]', track).indexOf(item) % originals.length;
            open(originals[idx], frame);
          });
          return;
        }
        if (frame.tagName !== 'BUTTON' && frame.tagName !== 'A') { frame.setAttribute('role', 'button'); frame.setAttribute('tabindex', '0'); }
        var title = item.querySelector('[data-showcase-slider-title]');
        if (title) frame.setAttribute('aria-label', title.textContent.trim());
        frame.addEventListener('click', function (e) { if (movedPx > 6) return; e.preventDefault(); open(item, frame); });
        frame.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(item, frame); } });
      });
      if (prevBtn) prevBtn.addEventListener('click', function (e) { e.preventDefault(); goTo(index - 1, true); });
      if (nextBtn) nextBtn.addEventListener('click', function (e) { e.preventDefault(); goTo(index + 1, true); });
      if (closeBtn) closeBtn.addEventListener('click', function (e) { e.preventDefault(); close(); });
      document.addEventListener('keydown', function (e) {
        if (!isOpen) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowRight') goTo(index + 1, true);
        if (e.key === 'ArrowLeft') goTo(index - 1, true);
      });
      // swipe inside the viewer
      var sx = null;
      viewer.addEventListener('pointerdown', function (e) { sx = e.clientX; });
      viewer.addEventListener('pointerup', function (e) {
        if (sx === null) return;
        var dx = e.clientX - sx; sx = null;
        if (Math.abs(dx) > 40) goTo(index + (dx < 0 ? 1 : -1), true);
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
    safe('intro', intro);
    safe('navigation', navigation);
    safe('seasons', seasons);
    safe('sliders', sliders);
    safe('accordions', accordions);
    safe('floorplans', floorplans);
    safe('showcase', showcase);
    safe('toc', toc);
    safe('gotable', gotable);
    safe('splitHeadings', splitHeadings);
    safe('reveal', reveal);
    safe('parallax', parallax);
    safe('refreshAfterLoad', refreshAfterLoad);
    html.classList.remove('lg-reveal');
    html.classList.remove('lg-loader'); // safety net if the intro could not run
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
