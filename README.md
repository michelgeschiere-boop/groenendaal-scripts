# groenendaal-scripts

Site script for **Landgoed Groenendaal** (landgoedgroenendaal.nl, Webflow). Built by Michel Geschiere.

- `groenendaal-v1.js` — all site behaviour, driven by `data-` attributes. Loaded with `defer` after GSAP, ScrollTrigger and Lenis.
- `webflow/global-css.css` — contents of the `[Global] Styles` component (attribute states, pseudo-elements, hovers).
- `webflow/site-head.html` / `webflow/site-footer.html` — Site settings → Custom code.

## Loading (site footer)

```html
<script defer src="https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/gh/michelgeschiere-boop/groenendaal-scripts@<commit>/groenendaal-v1.js"></script>
```

Always pin a commit hash, never `@main` (jsDelivr caches branches for up to 12 hours).

## Data attributes

| Module | Attributes |
| --- | --- |
| Reveal on scroll | `data-reveal-group` (container), `data-reveal-group-nested` (grid inside), `data-stagger="130"` (ms), `data-distance="2em"` (1.4 s per item), `data-start="top 82%"`, `data-ignore`. Pre-hidden by `html.lg-reveal` (head script, 3 s safety net). Never on sections with parallax photos. |
| Header | `data-nav` (gets `data-nav-scrolled="true/false"`), `data-nav-variant="over-image/light"` |
| Menu overlay | `data-menu` (gets `data-menu-state`), `data-menu-toggle` (header toggle; label swaps to `data-menu-close-text`, default "Sluiten"; icon morphs to a cross); the panel unrolls from under the header, `data-menu-link="bruiloft"` ↔ `data-menu-visual="bruiloft"` (photo + caption on hover/focus). Esc closes. |
| Seasons block | `data-seasons` (gets `data-season="spring/summer/autumn/winter"`, autumn/winter = dark brown), `data-season-tab="summer"`, `data-season-panel="summer"`, `data-season-now` ("Nu: zomer"), test with `data-season-force="winter"`. |
| Card slider | `data-slider` › `data-slider-track` (+ `data-slider-prev`, `data-slider-next`, greyed out at the ends). Desktop: section pins and vertical scroll moves the cards sideways; arrows scroll the page to match. Opt out: `data-slider-pin="false"`. |
| Heading reveal | Automatic masked line reveal (GSAP SplitText) on every h1/h2, `.seasons_panel-title` and `.tile_title`; `data-split="heading"` adds one, `data-split="false"` skips one, `data-split-reveal="lines/words/chars"`. Headings are left out of `data-reveal-group`. Needs SplitText.min.js in the footer. |
| Image parallax | `data-parallax="inner"` (clipping wrapper, img drifts ±6 %), `"hero"` (img sinks as the hero leaves), `"drift"` (block moves, desktop only); `data-parallax-amount="6"` |
| Accordion | `data-accordion` (`data-accordion-multiple="true"` to allow several open) › `data-accordion-item` (`data-accordion-open` = open on load) › `data-accordion-toggle` + `data-accordion-content`; `data-accordion-icon` rotates. |
| Floor plan | `data-floorplan` (`data-floorplan-default="verweyzaal"`) › `data-room="verweyzaal"` (plan) ↔ `data-room-item="verweyzaal"` (CMS panel item). Rooms without a panel item are static. Phones/tablets (≤991px): a tap on the plan or the added “Bekijk groot” button (in `.floorplan_below`) opens a full-screen viewer (`.lg-fp-viewer`): swipe to pan, pinch / double-tap / +− to zoom, tap a room (variant with panels) to select it and scroll to its panel. Browser back closes it. |
| Agenda | `data-agenda` (`data-agenda-max="3"`) › items with `data-event-end="YYYY-MM-DD"`. Past events are removed; an empty agenda hides itself (`data-agenda-empty`). |
| Wedding moments | `data-showcase-slider` › `data-showcase-slider-list` › `data-showcase-slider-item` › `data-showcase-slider-frame`, `data-showcase-slider-title`, `data-showcase-slider-subtitle`, `data-showcase-slider-gallery` (multi-image), `data-showcase-slider-details`; plus `data-showcase-slider-bar` and `data-showcase-slider-viewer` › `data-showcase-slider-viewer-track`, `data-showcase-slider-current`, `data-showcase-slider-close`, `data-showcase-slider-prev`, `data-showcase-slider-next`, `data-showcase-slider-slot="details"`. |
| Jobs | `data-jobs-exclude-current` on the "other jobs" list |
| Legal TOC | `data-toc` (link list, first link = style template) + `data-toc-source` (rich text with H2s) |
| GoTable | `data-gotable` on reservation links; widget script URL in `data-gotable-src` (link or `<html>`). Without it the link opens normally. |
| Text links | class `text-link`: native underline, redraws on hover (global CSS) |
| Layout variants | `data-layout-option="…"` — hidden layouts are removed before any init |
| Live-only overlays | `data-live-only` — never shown in the Designer / Editor |

Every module runs in its own `try/catch`; warnings are prefixed `[groenendaal]`. Nothing runs in the Webflow Designer.
