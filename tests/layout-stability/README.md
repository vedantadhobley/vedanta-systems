# Dynamic-region layout acceptance

Run against the normal dev frontend with the existing capped Playwright image.
No frontend, API, broker, route, or persistent fixture is created. The runner
clones the existing calendar fixtures and controls the public snapshot, search,
and SSE contracts in its private browser context.

```sh
docker compose -f docker-compose.found-footy-browser-test.yml run --rm -T --no-deps \
  -e FOOTY_BROWSER_URL=http://vedanta-systems-dev.<base-domain>/workspace/found-footy \
  --entrypoint node browsers /app/tests/layout-stability/run.mjs
```

Build the [existing browser image](../btop-browser/build.sh) if it is absent.
The source checkout is mounted read-only by the existing browser declaration.
The runner uses the actual Found Footy component. It adds no styling or
test-only application mount. `LAYOUT_PROFILE=document` is the default and sets
the explicit `scrollProfile` query override. Repeat with
`-e LAYOUT_PROFILE=contained` for the contained owner or
`-e LAYOUT_PROFILE=overlay` for the document-owned overlay preview.

Desktop Chromium and mobile-sized WebKit cover:

- bottom-of-page competition collapse without moving active-owner position,
  date controls, or the dynamic-region boundary in any sampled animation frame;
- small and large downward scrolls without reversed scrolling: native wheel
  delivery in Chromium, owner `scrollBy` in mobile WebKit;
- upward scrolling while retained space remains visible, then atomic release
  once the spacer is fully below the active viewport, without a scroll snap;
- viewport resize moving a partially visible spacer outside the viewport,
  releasing it without moving owner position or stable controls;
- repeated expansion/collapse without cumulative region or scroll-owner growth;
- long-to-short date replacement with the same competition, closed disclosure
  on the new date, disappearance/reappearance of that competition, and an empty
  current date;
- an authoritative REST snapshot, requested by SSE resync, shrinking the
  expanded result window;
- search results changing immediately to loading, then to a held short result;
- route exit removing all retained extent and leaving Home without false
  vertical overflow, while retaining the shell profile after the override query
  disappears;
- in contained mode, a viewport starting at the screen top and ending exactly
  at navigation, with no outer document overflow; and
- in overlay mode, active initialization without fallback, an unlocked native
  document owner, and a scrollbar rail ending exactly above navigation.

The geometry probe measures `data-dynamic-region`, `data-dynamic-content`, and
`data-layout-spacer`. It compares actual DOM rectangles, the active owner's
scroll offset, and its viewport origin and height, not screenshots or
predetermined row heights. Offscreen controls use
DOM activation so Playwright's automatic scroll-into-view does not alter the
measurement. Native Chromium wheel delivery is tested separately; Playwright
does not support wheel input in mobile WebKit. Browser time is fixed
without suspending timers or animation frames. The offscreen programmatic
search update blurs the input first. This isolates structural continuity from
WebKit's native focused-input reveal, which remains browser-owned.

For a focused rerun, pass `-e LAYOUT_ENGINE=chromium` or
`-e LAYOUT_ENGINE=webkit-mobile`, and optionally
`-e LAYOUT_SCENARIOS=collapse,snapshot`. Scenario names are `collapse`,
`date-same-league`, `date-empty`, `snapshot`, and `search`.

## Shell scrolling smoke

The [shell runner](../shell-scroll.mjs) uses the same browser declaration and
normal dev frontend. It clones calendar fixtures into one long competition;
it does not add CSS, a fixture route, or a service.

```sh
docker compose -f docker-compose.found-footy-browser-test.yml run --rm -T --no-deps \
  -e SHELL_BROWSER_URL=http://vedanta-systems-dev.<base-domain>/ \
  --entrypoint node browsers /app/tests/shell-scroll.mjs
```

`SHELL_BROWSER_URL` optionally replaces the origin from `FOOTY_BROWSER_URL`.
The matrix covers dev defaults at narrow and wide mouse/touch viewports, a
desktop document override, explicit desktop/mobile overlay previews, and an
explicit mobile contained preview. Narrow mouse and wide touch cold entries
check capability-based selection, not a
width heuristic. `SHELL_CASE` selects one or several comma-separated case names
from the runner. Chromium's hidden-scrollbar headless flag is removed so a
gutter-backed scrollbar can receive a real mouse drag. The desktop overlay case
drags its actual OverlayScrollbars thumb and requires the document offset to
change; it cannot pass by skipping a missing native gutter. A native wheel
event over the visible thumb must also scroll the document.

Checks cover cold Home and Workspace without false overflow, profile retention
through queryless SPA navigation, real long Found Footy content, Chromium small
and large wheel deltas, native PageDown/End/Home, native scrollbar dragging when
the engine exposes a gutter, header scroll-away, stationary bottom navigation,
the contained scrollbar/navigation boundary, scroll-to-top, resize across a
width breakpoint, and long-to-short route reset. The desktop default also
checks cross-path Back/Forward offset restoration using controlled btop frames.
Computed-style checks require contained root/body overflow isolation and
vertical overscroll suppression on the root and content owner; document mode
must retain its root scrolling. Overlay cases require active initialization,
unlocked root/body scrolling, one vertical rail in the fixed shell slot, no
false short-route overflow, and a hidden rail on short routes. Long content,
resize, and queryless SPA navigation must keep the rail above navigation and
retain the native document owner. They do not force or validate fallback paths.
These assertions catch a missing ownership boundary even when a short document
has no positive scroll range. They do not
simulate iOS rubber-banding or prove that its overlay indicator never flashes.
Mobile WebKit uses owner scrolling to check geometry; it does not claim native
wheel/touch delivery.

This is deterministic engine acceptance. It does not prove physical-iPhone
dynamic browser bars, touch momentum, keyboard, rotation, history restoration,
or native media gestures. It does not enable production contained scrolling or
change visual styling. See the [shell plan](../../docs/plans/frontend-shell.md)
for the complete device acceptance contract.

2026-10-21: the complete document-profile matrix passed on the normal dev
frontend in Chromium and mobile-sized WebKit, including resize-triggered
retained-space release. This is source/dev verification, not a production
deployment or physical-device acceptance.

2026-10-23: the complete document and contained matrices and all shell smoke
cases passed on the normal dev frontend. Desktop default Back/Forward restored the
controlled btop offset (200 → 0 → 200 → 0 → 200). Contained viewport bottoms
matched navigation tops at each tested size; the outer document stayed at zero
without overflow. The document fallback and physical-device limits above remain
unchanged.

The overlay preview also passed the complete layout matrix and shell smoke in
Chromium and mobile-sized WebKit on 2026-10-23. Root/body scrolling stayed
unlocked on short and long routes. The desktop thumb drag moved the document
from 0 to 1461; a native wheel event over that thumb moved it to 1509. Overlay
rail bottoms matched navigation tops before and after resize, and short-route
rails stayed hidden without false overflow. This does not verify fallback
paths or physical-phone browser behavior.
