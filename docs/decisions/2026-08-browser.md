# Decisions — 2026-08-browser

Historical entries preserved from the original decision log. Statements describe
their recorded date, not current deployment. See the [decision index](./README.md)
and the [documentation index](../README.md) for current behavior owners.

## 2026-08-30 — Consume backend-owned fixture presentation and targeted live hints

**Context.** The portal previously received API-Football status codes, rebuilt
their taxonomy in React, stored fixtures in Found Footy's processing buckets,
and converted structural fixture and video hints into full-window refreshes.
That duplicated provider policy, let period transitions trigger reordering,
amplified reads, and left non-replaying SSE/NATS gaps after reconnect or mobile
sleep.

**Decision.** Adopt Found Footy FF-077 as a coordinated breaking contract. REST
and `fixture.status` share the backend-owned `presentation_state`, nullable
`clock`, provider `status`, and `display` projection. Provider status codes are
opaque display data in this repo. React stores one fixture collection and uses
`presentation_state` as its sole grouping classification. Inline status/time
messages patch in place; coalesced `fixture.update` IDs resolve through a
targeted fixture read; `event.video` resolves through a targeted event read.

Retain full REST reconciliation for initial setup, browser/SSE/NATS recovery,
page restore, online, deliberate stream resume, midnight, and timezone-mode
change. Model live versus pinned date intent separately; any selection of today
follows live, while another date pins. Keep every playing carryover fixture
visible in the live view. Abort superseded snapshots and
replay live messages that arrive during a snapshot before declaring its state
current.

The shared NATS contract replaces `fixture.clock` with `fixture.status`; no
permanent compatibility path exists. This frontend, Found Footy producer, and
shared schema must deploy together.

**Consequences.** The backend is the sole owner of provider-status meaning.
Half-time and other within-group transitions no longer fetch or reorder the
window. Structural work scales with changed fixture IDs, while video placement
scales with one event. Mobile wake after midnight follows the new live day;
explicitly pinned history remains pinned and revalidates. This supersedes the
browser-owned provider taxonomy in the 2026-08-23 decision while retaining its
separation between processing and presentation state.

---

## 2026-08-30 — Make the document the mobile scroll and viewport owner

**Context.** The portal locked `html` and `body` to the dynamic viewport and
scrolled a fixed inner container. This prevented mobile browser chrome from
following ordinary page scroll. `viewport-fit=cover` exposed the physical
screen but the shell applied no safe-area insets, so an installed iPhone app
could place its header beneath the status bar or Dynamic Island. Found Footy
and Spin Cycle also retained their largest historical content height through a
phantom spacer. That height had no bounded lifetime and could leave growing
blank scroll range.

**Decision.** Use normal document scrolling as the sole page scroll boundary.
Let native scroll anchoring handle disclosure changes first; any future custom
anchoring must be scoped to one interaction and must not preserve impossible
empty height. Apply CSS safe-area environment values to the header, content
gutters, fixed bottom navigation, and document terminus. Restore browser zoom
and selection. Publish a web app manifest with `display: standalone`; retain a
black full-bleed background while keeping interactive content inside the safe
area.

**Consequences.** iOS Safari and Chrome may minimize their browser UI in
response to document scroll, but a normal tab cannot command or permanently
hide that UI. An installed home-screen app has no browser toolbar, while the
iOS status bar remains and is accommodated by the shell. The obsolete
render-phase height measurement, keyboard `scrollTop` timer, and phantom
spacer are removed. Physical iPhone testing remains the acceptance gate for
dynamic bars, installation, disclosure context, and keyboard behavior.

**Deployment status (2026-08-30).** The owner authorized production deployment
before the physical-device pass. Production runs frontend source `2ef3ba5`
with bundle `index-zClZ8SA7.js`. The portal, manifest, API, and Found Footy
health checks pass; physical iPhone behavior is validating.

---

## 2026-08-30 — Preserve disclosure position with transient scroll space

**Context.** The preceding mobile-shell change correctly removed the fixed
inner scroll container and the route-lifetime content-height maximum. It also
removed an intentional interaction: a collapse left temporary dead space so
the browser did not clamp the page or snap the user's viewport. Native scroll
anchoring does not provide that contract.

**Decision.** Keep the document as the sole scroll owner. Before an explicit
Found Footy or Spin Cycle disclosure change, capture the real document height
and scroll position. After React commits the change, retain exactly the height
removed by that transition and restore the captured position before paint. Do
not trim that space during the transition. On later document scroll events,
reduce it to only the portion still required by the current viewport; expansion
may also consume it. Do not use a route-lifetime high-water mark, render-phase
measurement, or unannounced spacer growth.

**Consequences.** Collapse keeps the page visually stationary and the resulting
dead space disappears as the user scrolls away. The mechanism remains compatible
with iOS document scrolling and cannot accumulate the largest height seen across
unrelated route states. This supersedes only the native-anchoring disclosure
clause of the preceding decision; its viewport, safe-area, zoom, and manifest
choices remain in force. Physical iPhone verification remains required.

**Deployment status (2026-08-30).** Production runs frontend source `3b2c8c6`
from image `sha256:62047f49637576a9ca669fd929196d41951969fd77fc611ae0051bf99a7c3e38`
and serves bundle `index-Dq67Ahc6.js`. Only the frontend container was
recreated with `--no-deps`; the API container retained its existing identity
and start time. The public portal, bundle, API, and Found Footy health checks
pass. Physical iPhone disclosure behavior remains validating.

---

## 2026-08-30 — Release retained space only after it leaves the viewport

**Context.** The first transition-scoped replacement reduced its spacer on
every scroll event. Each upward movement shortened the document by the same
amount and left the user pinned to its new maximum, so reversing direction
could not scroll down. Mobile browser-bar resizing could trigger the same path.
Date navigation also bypassed the disclosure hook even though its fixture
region changes height below an otherwise stable control region. Short pages
still allowed elastic vertical movement on mobile despite having no overflow.

**Decision.** Keep the full transition spacer while any part of it intersects
the viewport. Release it in one step only after its top edge is at or below the
viewport bottom; removal then changes no visible geometry. Suppress native
scroll anchoring during the React disclosure handoff. Apply vertical
`overscroll-behavior: none` without disabling normal document scrolling. Route
explicit Found Footy date actions through the same pre-layout capture and close
their old disclosure state in that commit. The advisory and date selector form
the stable upper boundary; fixture content below them is the variable region.

**Consequences.** A user can reverse direction normally while retained dead
space remains visible. Mobile browser chrome cannot progressively consume that
space, short routes do not rubber-band, and date or disclosure changes keep the
stable controls at the same viewport coordinates. The route-lifetime high-water
pattern remains prohibited.

**Deployment status (2026-08-30).** Production runs frontend source `cf93eba`
from image `sha256:03356e2077346417df5e89181334a497264d8c08944838165a08db71afbb7d54`
and serves bundle `index-B39lHdz7.js`. Only the frontend container was
recreated with `--no-deps`; the API container retained its prior image and
start time. Public Chrome assertions pass for short-route overflow, reversible
collapse scrolling, and date-boundary stability through snapshot settlement.
The portal API and Found Footy health checks pass. Physical iPhone browser-bar
behavior remains validating.

---

## 2026-08-30 — Keep vertical document scrolling unconstrained

**Context.** Applying `overscroll-behavior-y: none` to both `html` and `body`
prevented trusted desktop wheel input from advancing the production document,
despite measurable vertical overflow. A runtime comparison restored wheel
scrolling immediately when both declarations returned to `auto`. The rule was
introduced to suppress elastic movement on short iOS routes, but it changed the
global scroll owner and broke content-rich routes.

**Decision.** Remove the global vertical overscroll declarations. Keep only the
horizontal overscroll constraint. Do not solve short-route bounce, standalone
safe-area composition, or bottom-navigation geometry by constraining the
document's vertical scroll behavior. Those concerns belong to the shared shell
and must preserve native wheel, touch, keyboard, scrollbar, and browser-chrome
behavior.

**Consequences.** Desktop scrolling works again. Short-route elastic movement
remains an explicit shell redesign concern rather than a global CSS side effect.

**Deployment status (2026-08-30).** Production runs frontend source `ab3ff4c`
from image `sha256:753881c2eae41c7680e2344532139c7ed1d66f747132e578a7a4dcd84ab74f89`
and serves bundle `index-BRDYljc1.js`. Only the frontend container was
recreated with `--no-deps`; the API retained its existing image and start
time. Trusted desktop Chrome wheel tests pass in both directions across
disclosure and date transitions. The public portal, API, and Found Footy
health checks pass. Physical iPhone browser and standalone behavior remains
validating.

---

## 2026-08-30 — Keep retained share targets outside the bounded fixture snapshot

**Context.** Found Footy retains directly addressable fixture and event rows
after they leave its public completed-history window. The portal BFF already
requested those rows for `v=<event-id>` links but discarded them after deriving
the kickoff date. Snapshot replacement then left React with no fixture to
render. A media element also cannot distinguish a terminal `410` from a
retryable delivery failure before it mounts.

**Decision.** Evolve the BFF event route into a composite retained-target read.
Return the targeted fixture and event, and probe an optional share with a
server-side redirect-disabled GET: `302` is available, `410` removed, and `404`
unknown. Keep that projection separate from the bounded snapshot and ordinary
date index. Let `v` own target intent; use `d=YYYY-MM-DD` for clean pinned
history entries. Only user date selection or restoration of a clean history
entry releases the target. Mount the Found Footy provider at its route so its
requests, timers, and SSE connection share route lifetime.

**Consequences.** Reload, reconnect, wake, midnight, timezone changes, and
snapshot replacement cannot erase a retained target. Back restores the target;
Forward restores the selected clean date. Removed and unknown media remain
terminal presentation states and never enter autoplay recovery. The current
Found Footy media endpoint cannot prove that an arbitrary `s` belongs to `v`;
strict pair validation would require a later producer contract.

**Deployment status (2026-08-31).** Production runs the implementation from
`e8dc75e`. The frontend and API were rebuilt and recreated with `--no-deps`;
btop, Found Footy, NATS, databases, and the proxy stack were untouched. The
frontend image is
`sha256:a77ed0a8913459ae48830f3ff6193d808a441dd6344c1cef99bd023dd3836ac9`,
the API image is
`sha256:3dea7242dde9a02a12c23c7e7744212cf8d1e1874952f49d8c343ea0e311d710`,
and production serves `index-DQk5n_lG.js`. Portal and Found Footy health pass;
both NATS bridges reconnected; the exact retained share resolves its fixture,
event, and available media; and the crawler path emits matching video metadata.
Physical-device interaction remains validating. Live development browser
verification remains blocked by Found Footy's existing development
migration-chain drift.

---

## 2026-08-31 — Keep local media overlays orthogonal to fixture disclosure

**Context.** The retained-share implementation routed every `v` and `s` URL
change through historical-target resolution. A local clip click already had a
rendered fixture and open disclosure path, but its shareable URL replacement
was misclassified as a direct share entry. The shared-target loading and
auto-open effects then collapsed and reconstructed the accordion under the
modal, changing layout and scroll position.

**Decision.** Keep one video modal and player with two entry adapters. Mark an
exact event/share URL replacement initiated by the mounted browser as local and
skip retained-target resolution and disclosure reconstruction for that entry.
Reset disclosure only for an actual canonical date change. Keep the marker in
memory only; clear it on date navigation or route exit so reload, new-tab, and
later history restoration use the full retained-share path.

**Consequences.** A local video click changes only modal state and its
shareable URL. The existing competition, fixture, event, and document position
remain stable. Direct and restored links still fetch out-of-window context,
select the correct date, expand the target path, and open the same player.

**Deployment status (2026-08-31).** Production runs `6bb73f8` from frontend
image
`sha256:f58717e9b148c46f7da287e22eaf19e53581bb1278f55b06a14d07492021435f`
and serves `index-Bn-nvfZu.js`. Only the frontend was rebuilt and recreated
with `--no-deps`; the API and btop containers retained their prior images and
start times. Public portal and Found Footy health checks pass. Interactive
accordion and scroll preservation remains validating in the browser.

---

## 2026-08-31 — Reflect local media URLs without route navigation

**Context.** The local-origin marker prevented retained-target resolution and
disclosure reconstruction, but the local clip handler still called React
Router for its clean-URL-to-video-URL replacement. Opening an overlay was
therefore still represented as navigation. Mobile browsers could change the
document position on that first route transition even though application code
did not request a scroll.

**Decision.** A clip selected from the rendered fixture tree opens only local
modal state. Reflect its shareable `v` and `s` URL with
`window.history.replaceState`, preserving the existing history state object,
and do not notify React Router. Keep direct entry, reload, new-tab, and
Back/Forward restoration on the routed retained-target path.

**Consequences.** Local media opening cannot run route effects, reset
disclosure, or invoke router scroll behavior. The address bar remains
shareable. A real history restoration still reconstructs the retained fixture,
event, disclosure path, and player. This supersedes the in-memory local-origin
marker mechanism from the preceding decision; the one-player/two-entry-adapter
model remains unchanged.

**Deployment status (2026-08-31).** Production runs `cfde00d` from frontend
image
`sha256:83f65315b0e9db5c16e3bc706443ccf127b474be74b21cd85ef0a81a8f89b09a`
and serves `index-BYJutods.js`. Only the frontend was rebuilt and recreated
with `--no-deps`; the API and btop containers retained their prior IDs, images,
and start times. The public portal, JavaScript asset, global API health, and
Found Footy health pass. Physical iPhone scroll preservation remains
validating.

---
