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
The runner uses the application's document-scroll profile and actual Found
Footy component. It adds no styling or test-only application mount.

Desktop Chromium and mobile-sized WebKit cover:

- bottom-of-page competition collapse without moving document position,
  date controls, or the dynamic-region boundary in any sampled animation frame;
- small and large downward scrolls without reversed scrolling: native wheel
  delivery in Chromium, native `scrollBy` in mobile WebKit;
- upward scrolling while retained space remains visible, then atomic release
  once the spacer is fully below the viewport, without a document snap;
- viewport resize moving a partially visible spacer outside the viewport,
  releasing it without moving document position or stable controls;
- repeated expansion/collapse without cumulative region or document growth;
- long-to-short date replacement with the same competition, closed disclosure
  on the new date, disappearance/reappearance of that competition, and an empty
  current date;
- an authoritative REST snapshot, requested by SSE resync, shrinking the
  expanded result window;
- search results changing immediately to loading, then to a held short result;
  and
- route exit removing all retained extent and leaving Home without false
  vertical overflow.

The geometry probe measures `data-dynamic-region`, `data-dynamic-content`, and
`data-layout-spacer`. It compares actual DOM rectangles and the document scroll
offset, not screenshots or predetermined row heights. Offscreen controls use
DOM activation so Playwright's automatic scroll-into-view does not alter the
measurement. Native Chromium wheel delivery is tested separately; Playwright
does not support wheel input in mobile WebKit. Browser time is fixed
without suspending timers or animation frames.

For a focused rerun, pass `-e LAYOUT_ENGINE=chromium` or
`-e LAYOUT_ENGINE=webkit-mobile`, and optionally
`-e LAYOUT_SCENARIOS=collapse,snapshot`. Scenario names are `collapse`,
`date-same-league`, `date-empty`, `snapshot`, and `search`.

This is deterministic engine acceptance. It does not prove physical-iPhone
dynamic browser bars, touch momentum, keyboard, rotation, history restoration,
or native media gestures. It does not enable the contained shell profile or
change visual styling. See the [shell plan](../../docs/plans/frontend-shell.md)
for the complete device acceptance contract.

2026-10-21: the complete matrix passed on the normal dev frontend in Chromium
and mobile-sized WebKit, including resize-triggered retained-space release.
This is source/dev verification, not a production deployment or physical-device
acceptance.
