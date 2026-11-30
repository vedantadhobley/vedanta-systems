# Found Footy media playback

Current behavior, confirmed defects, and the acceptance contract for Found
Footy clips. This document owns media playback behavior; the general frontend
plan owns component extraction and visual migration.

## Delivery and entry paths

Ordinary clip clicks and shared links converge on the same media element and
same-origin URL:

```text
fixture clip button or shared-link resolution
  -> VideoModal
  -> /api/found-footy/video/<share-id>
  -> vedanta-systems BFF
  -> found-footy read API redirect
  -> Garage ranged object response
```

The BFF forwards `Range`, follows the internal presigned redirect, preserves
`206`, `Content-Range`, `Content-Length`, and `Accept-Ranges`, and streams the
body without nginx buffering. Entry-path differences occur before the modal:
a shared link resolves and navigates to its event first; an ordinary click
already has the clip URL. They must not produce different player behavior.

Those entry paths also have different disclosure responsibilities while using
the same modal and player:

- a local clip click starts from an already rendered event. It updates the
  shareable `v` and `s` URL but must not resolve a historical target, change
  date intent, reset disclosure, or move the document; and
- a direct, reloaded, or history-restored share has no trustworthy in-memory
  fixture path. It resolves the retained target, selects its date, reconstructs
  the competition/fixture/event disclosure, and then opens the same modal.

A local clip open reflects its shareable `v` and `s` values with native history
replacement while preserving React Router's history metadata. It does not
dispatch a route transition, rerun retained-target resolution, or alter the
document position. Reload, a new tab, and a later Back/Forward restoration do
enter through React Router and therefore use the full shared-link path.

Closing either a locally opened or routed player reflects the selected-date
URL with the same native history replacement. Remove `v` and `s`; retain
`d=YYYY-MM-DD` when the selected date is not today. Close button, Escape, and
backdrop dismissal share this path. Do not navigate, reset disclosure, move
the document, refetch, or restart SSE. Preserve Router metadata and history
length. A clean reload must not reopen the dismissed player.

The mounted source route remains unchanged during this overlay session. In
particular, closing a routed historical share keeps its retained fixture and
event visible and eligible for recovery until real navigation or route exit.
The cleaned address is the next entry's intent, not a command to discard the
current source context. Reload or history restoration reads that clean date
URL without resolving the old event; dates outside the ordinary snapshot then
follow normal date-window behavior. This does not persist an invisible share
target in browser storage or introduce a second routing state machine.

This split is intentional architecture, not a scroll workaround. During a
local overlay session, `v` and `s` are reflected share metadata; React Router's
location remains the source route. Do not reintroduce an in-memory origin
marker, route navigation, delayed scroll restoration, or device-specific
branch for this case. If the product later requires Back to close a locally
opened player, replace this contract with an explicit background-location
modal route rather than partially synchronizing Router with the reflected URL.

The current fix does not make `VideoModal` the reusable site-wide dialog
primitive. The frontend re-foundation must still provide top-layer or portal
ownership, background inertness, scroll locking that preserves the active
shell scroll owner, focus entry and containment, Escape and dismiss behavior,
and focus restoration. URL reflection and routed-entry reconstruction remain
route-adapter responsibilities outside that dialog primitive. See the
[frontend re-foundation plan](./plans/frontend-refoundation.md#3-establish-behavior-primitives).

A 2026-08-23 production sample returned `206`, delivered the first MiB in
0.31–0.35 seconds, and had a 0.11–0.13 second time to first byte. This proves
that sample and route, not every device or clip. Diagnose future reports by
separating delivery timing from player-state classification.

## Expired media and historical share context

Found Footy retains fixture, event, candidate, asset, and share records after
retention reclaims the Garage object. Targeted fixture and event reads can
therefore recover historical context outside the ordinary public date window.
The raw media resource deliberately remains a media resource:

- active or superseded media returns bytes through the redirect and BFF;
- reclaimed or removed media returns `410 Gone`; and
- a never-minted share ID returns `404 Not Found`.

Do not turn `/api/found-footy/video/<share-id>` into an HTML or application
redirect. It is used as `<video src>` and by Open Graph video metadata.

Current portal share URLs contain both `v=<event-id>` and `s=<share-id>`. The
retained event ID is sufficient to request the historical context without a
new share lookup. The BFF's `/event/<event-id>` adapter now returns the targeted
fixture and event instead of reducing them to a kickoff date. React stores that
target independently of the ordinary bounded snapshot, so an old link can
render after its fixture leaves the public window.

The target response also distinguishes unavailable media from a retryable
media failure. It keeps fixture/event context open and displays **video no
longer available** without mounting a player retry loop.

In the source/dev nullable-event consumer, retained-target lookup replaces a
present event in place and preserves the
producer's sibling order. An absent retained event is included without sorting
by its potentially unknown clock. Removed events render in a separate
**Shared historical event** section, with **position unknown** when the minute
is absent; they do not become the newest item in the ordinary timeline.
Ordinary events with unknown minutes retain their producer-supplied positions.

Entry through `v=<event-id>` owns that targeted projection:

- while the entry URL contains `v`, reload resolves the retained event;
  reconnect, wake, and snapshot replacement within the mounted source route
  retain or reacquire the targeted fixture and event outside the bounded public
  window, even after player dismissal cleans the address;
- resolving `v` selects the fixture's timezone-local date, then opens the
  target competition, fixture, and event after the projection commits;
- a user-initiated date action creates a clean history entry without `v` or
  `s`, releases the targeted projection, and resets disclosure for the chosen
  date; and
- browser Back restores the shared URL and reacquires its target. Forward must
  restore the clean date entry, so the selected date belongs in route history
  state or an explicit URL value rather than only transient React state.

When a user presses a date control and it selects the next non-empty date, that
skip is one user-initiated date action and follows the same cleanup. The
programmatic date switch that resolves `v` preserves `v`, `s`, and the targeted
projection even when the target crosses empty dates. Reconnect, ordinary
snapshot replacement, midnight, and timezone recomputation are also not user
date choices and cannot discard the mounted shared source's target. The shared
target selects its timezone-local kickoff date; midnight does not advance it.

A new Found Footy context endpoint is not required for current portal links.
The existing `v=<event-id>` identifies the retained event, and the existing
targeted event and fixture reads provide its history. The BFF must preserve
that projection instead of reducing it to a date; the current adapter does.

React receives authoritative media availability before it decides whether to
mount a player. The BFF sends a server-side `GET` to
the existing media endpoint with redirect following disabled. Found Footy's
`302` means available, `410` means removed, and `404` means unknown. Because
the BFF does not follow the `302`, it never requests the Garage bytes during
this probe. It exposes one composite frontend projection without changing
Found Footy's API:

```json
{
  "found": true,
  "eventId": "00000000-0000-0000-0000-000000000000",
  "date": "2026-08-14",
  "kickoff": "2026-08-14T16:00:00Z",
  "fixture": { "id": 123, "events": [] },
  "media": {
    "share_id": "s_abc123",
    "state": "removed"
  }
}
```

`media.state` is `available`, `removed`, or `unknown`; active versus superseded
is not a frontend distinction because both play through the stable media URL.
Found Footy's upstream `404` becomes `unknown` inside a successful composite
response when the event context exists. Event absence remains a BFF `404`, and
upstream failure remains `502`. This preserves valid historical context even
when a supplied share ID is unknown. A future share-only canonical URL would
require a Found Footy-owned share-to-event lookup, but that is not required for
the current `v` plus `s` contract. The typed Express card renderer shares the
retained-target lookup used by GUI links and consumes the direct producer
presentation fields: event `id`, `kind`, `presentation`, clock fields, and
explicit video `share_id`. It does not recreate legacy underscore fields or
football meaning. It omits `og:video` for removed or unknown media while
retaining event-specific page metadata. nginx routes crawlers to that renderer;
dev tests call its API route directly because dev has no nginx.

Card repair/consolidation and player-dismissal deployment evidence live in the
[release records](../deploy/releases/README.md). This document owns behavior,
not a second release ledger.

## Required interaction contract

- Every clip starts muted, inline, and requests autoplay at element
  initialization.
- Overlay entry/dismissal follows the [URL contract above](#delivery-and-entry-paths).
- Native controls start hidden.
- A deliberate touch tap reveals controls on mobile. Actual mouse movement
  reveals them on desktop. Keyboard focus also reveals them. The source/dev
  fullscreen request described below also reveals native controls.
- The custom unmute control remains available until native mute state changes.
- Once native controls are visible, the browser owns play, pause, and seek.
  Application recovery logic must not mutate playback during that interaction.
- A rejected autoplay request may expose **Play video**.
- A confirmed media error may expose **Retry video**.
- Loading and buffering never expose either action and never trigger an
  automatic pause/play reset.

## Viewport-bounded player (source/dev)

The modal has one dynamic-viewport height budget for metadata, actions and the
media region. It consumes the shell's safe-area tokens at its boundary, with
environment-variable fallbacks for the existing production shell. The video
fits the remaining region without cropping or stretching. Metadata is limited
to two lines per field, or one line in short viewports; complete text remains
in the DOM and title attributes. Close/share/download and custom unmute have
44px targets. Once native controls are requested, custom unmute moves above
their bottom transport strip.

On a touch device, playing video in reported landscape requests native video
fullscreen. This includes playback starting already landscape, resuming after
turning sideways while paused, and turning sideways during playback. Paused,
ended, hidden or unloaded video does not trigger it. Desktop viewport resizing
is not rotation. The
[fullscreen hook](../src/lib/use-video-fullscreen.ts) prefers WebKit's native
video API where available, otherwise the standard Fullscreen API. It reveals
native controls but does not change playback, mute state, source or route.

The landscape fallback uses the entire browser viewport, without the panel's
maximum width, gutters or metadata row. Actions overlay the image within safe
areas. Media remains uncropped and unstretched: square, portrait and even 16:9
clips can have black bars on a wide phone. Fullscreen does not mean cropping
the picture to fill every pixel.

Automatic native entry is best-effort. The
[Fullscreen standard](https://fullscreen.spec.whatwg.org/)
allows user-generated orientation changes, but browser implementations and
WebKit's native media gesture restrictions differ. If entry is rejected or
unsupported, retain the expanded inline view; where a fullscreen API exists,
the explicit **Enter fullscreen** button allows a user-gesture retry. Do not
fake play/unmute gestures or repeatedly request entry. Make at most one automatic
attempt per clip and landscape visit: recurring playback/readiness events after
buffering, rejection or deliberate fullscreen exit cannot reopen it. Explicit
fullscreen retry remains available; a return to portrait or a newly opened clip
re-arms automatic entry. Returning to portrait restores the normal modal and
requests exit only from fullscreen this policy entered automatically, not
fullscreen the user entered manually. Exiting native fullscreen
while still landscape does not immediately reopen it.

Rotation keeps the same video element and page position. It does not lock
orientation, change the shared scroll owner or promote the unfinished shell.
Physical-phone verification remains required for browser permission behavior,
real browser chrome, safe areas, native scrubbing and fullscreen exit.

On the existing dev Found Footy page, `?previewPlayer=1` opens bundled
`/videos/moon.mp4` with neutral sample text. It needs no functioning development
Found Footy API or unexpired share. Share/download are suppressed and the flag
is dev-only; it is a layout preview, not match data or a separate UI service.

The [player regression](../tests/found-footy-landscape.mjs) runs on the normal
dev route in Chromium and mobile WebKit. It checks short/long captions, local
and shared entry, 390×844 through 812×280 viewports, simulated safe insets,
44px actions, actual unmute/control reveal, playing and paused rotation, media
node/source identity, dismissal scroll and terminal unavailable states. The
overlay sits above bottom navigation and its opaque black panel keeps page
text out of the metadata. The bundled sample is square; decoded wide/tall
media and physical-phone behavior still need acceptance. The capped one-shot
browser service provides writable `/var/tmp` for WebKit media buffering while
keeping its root filesystem read-only.

The [rotation regression](../tests/found-footy-rotation.mjs) exercises landscape
startup/resume, automatic entry, rejection/manual retry, deliberate-exit
suppression, orientation and playback guards, pending entry, and cleanup in
Chromium and mobile WebKit. Its fullscreen and screen-orientation
APIs are controlled stubs: these prove application policy, not that an iPhone
will grant an automatic native-fullscreen request.

Ordinary startup/resume checks decode the bundled sample. The source-change
case tests React replacement and fullscreen re-arming with controlled media
state, not a second decode. A decoded two-source fixture repeatedly closed
headless WebKit, including a control that blocked the second automatic entry;
one runner also reported an OOM at the unchanged 1 GiB cap. That does not
establish the runtime fix as its cause or certify decoded clip switching.
Keep consecutive real-clip switching in landscape in physical-phone acceptance.

## Casting (deferred)

Casting is tabled as of 2026-11-30. No casting implementation or deployment is
authorized by this discussion. The current video explicitly disables remote
playback and has no custom AirPlay or Google Cast integration.

The proposed experience is one Found Footy route-owned playback session, not
one connection per modal or a site-wide casting framework. Show device selection
in the player and a persistent connected indicator while browsing fixtures.
Closing the overlay should not disconnect the receiver; selecting another clip
should load it into that same session. After a clip ends, retain the connection
while the browser/receiver permits, without an automatic clip queue or fake
keepalive media. Keep stopping media, dismissing the overlay and disconnecting
the receiver distinct. Confirm route-exit policy before implementation.

AirPlay can use the browser's native route picker; Google Cast's sender SDK can
use the default media receiver without a custom TV application. Their support
is not interchangeable: Google's web sender does not support iPhone Chrome.
Use capability detection, explicit user device selection and real-device tests.
See [Apple's AirPlay control guide](https://developer.apple.com/documentation/webkitjs/adding_an_airplay_button_to_your_safari_media_controls)
and [Google's web sender support](https://developers.google.com/cast/docs/web_sender).

Implementation must separate playback/output ownership from modal visibility.
The current modal unmounts on close, replaces the media node on URL changes and
resets local mute/playback state for every clip. For AirPlay/native routing,
retain a media element rather than deliberately tearing down the chosen output;
this does not guarantee receiver continuity across every source change. For
Google Cast, load new clips through the existing Cast session. Preserve local
muted autoplay, but do not apply local startup recovery, forced mute or automatic
phone fullscreen to active remote playback.

Pass an absolute public HTTPS media URL to the receiver, not an internal Garage
redirect or a development/tailnet hostname. Verify receiver access, range/CORS
behavior, codec support, seeking and expired media. The existing public media
proxy is the starting point; no extra streaming service or NATS subject is
selected. Start with native controls before adding broader session management.

## Fullscreen follow-up: orientation lock (under discussion)

The requested behavior is landscape fullscreen when a playing phone is turned
sideways, and when a clip starts or resumes with the phone already sideways.
The user also wants this when the phone's orientation lock is enabled. This is
a product goal, not a claim that current browsers permit every case.

The source/dev hook now checks the same entry policy on playback readiness,
playback start and screen-orientation changes. Starting or resuming already
landscape no longer needs another rotation. This is not an orientation-lock
bypass: screen orientation describes the displayed orientation, not an
independent physical-posture sensor. An OS orientation lock can keep both the
viewport and reported screen orientation in portrait while the handset is
sideways.

Sensor-based posture detection is a separate, permission-gated option, not an
orientation-lock bypass. On browsers that require it, requesting sensor access
needs a user gesture and secure context. Sensor permission does not grant native
fullscreen or the ability to force landscape. The
[device-orientation specification](https://www.w3.org/TR/orientation-event/)
and [screen-orientation specification](https://www.w3.org/TR/screen-orientation/)
describe these distinct APIs. WebKit's
[orientation-lock support discussion](https://bugs.webkit.org/show_bug.cgi?id=257695)
records historical iPhone/iPad restrictions, not acceptance on today's devices;
capability-check and test actual target browsers before selecting an approach.

Further implementation discussion must separate locked-screen posture detection,
native fullscreen entry and landscape control.
Preserve explicit fullscreen fallback, uncropped media, deliberate user exit,
playback position and the underlying page. Neither sensor prompts nor forced
orientation are part of the ordinary landscape-start fix. Physical-phone
permission and fullscreen acceptance remain required before promoting that
source/dev change.

## State model

Keep these states distinct:

| State | Evidence | UI/action |
|---|---|---|
| initializing | media element mounted; no outcome yet | clean black player |
| playing | `playing` plus advancing `currentTime` | video |
| paused | native deliberate pause | remain paused |
| buffering | `waiting`, no buffered future data, or network still loading | wait; no recovery action |
| autoplay-blocked | newest `play()` promise rejected | **Play video** |
| false-playing | unpaused timeline is stationary despite buffered future data | one startup-only reset |
| media-error | media element exposes an error | **Retry video** |

An authoritative `media.state: removed` is not `media-error`. It renders the
historical context and unavailable message without mounting a retrying player.

The same rule applies to `unknown`, with **video not found** as the terminal
copy. Neither state exposes download, unmute, autoplay recovery, or Retry.

## Updated-clip visual preview (dev only)

The existing dev Found Footy page accepts `?previewClipUpdate=1`. It opens the
real player on one public clip and displays a compact, dismissible updated-clip
tab at the video's upper-right edge. **Switch** loads another public clip of
the same event; dismissing the tab leaves playback untouched. The preview
suppresses Share and Download because its samples come from production while
the development Found Footy API is unavailable. Reload to replay the preview.

This is a visual and interaction study, not live replacement detection. It
does not subscribe to clip changes, modify Found Footy, or ship in the
production UI. The two sample shares may expire. Only promote a final design
after physical-phone review and a genuine clip-version signal that
distinguishes media replacement from other `event.update` messages.

Stale play promises must not overwrite a newer state. Seeking, a deliberate
pause, a hidden document, and an ended video are never false-playing evidence.

## Implemented safeguards and remaining verification

### Buffering is not recovery evidence

The previous watchdog accepted `readyState >= HAVE_CURRENT_DATA` as enough
proof that playback should advance. That state only guarantees the current
frame and caused normal progressive-download latency to trigger recovery.

The 2026-08-23 implementation classifies a stationary startup as false-playing
only when at least 0.75 seconds is buffered ahead of `currentTime`, the network
is not loading, the element is not paused or seeking, and no startup progress
has ever been observed. Loading or buffering resets the observation deadline.
The one automatic pause/play reset is startup-only. The watchdog stops when
native controls appear, so it cannot interfere with deliberate playback or a
native seek.

### Native iOS scrubbing requires device verification

The application does not implement a seek bar and does not assign
`video.currentTime`. Explicit `seeking`/`seeked` guards remain, and revealing
native controls disables automatic recovery entirely. This must still be
verified on a physical iPhone.

The former `touch-action: pan-y` declarations on `body` and `#root` were
removed so native media controls receive browser-default touch behavior.
On-device isolation must confirm whether that resolves the scrubber that
visually lagged the finger and committed on release.

### Page lifecycle is browser-owned

The inline iOS `pagehide` handler previously paused every video and cleared its
`src` while React still owned the old prop. It is removed. The browser owns
suspension for a mounted player; React cleanup pauses media when the modal
actually unmounts. Background, foreground, and back-forward restore remain
physical-device acceptance cases.

### Native volume and React mute state stay synchronized

Native `volumechange` now updates React's `isMuted` as well as preserving the
last audible volume. The custom unmute control follows native mute changes.

### Automated development verification

An instrumented headless Firefox pass on 2026-08-24 exercised both a retained
shared link and an ordinary clip-button opening through the development BFF.
In both paths, the video started muted and inline with controls hidden, advanced
about four seconds without a recovery action, and exposed the custom unmute
control. Unmute preserved playback. Actual mouse pointer movement over the
video enabled native controls. A deliberate pause remained paused for five
seconds without watchdog interference, and a programmatic range seek resumed
past the requested timestamp.

This verifies the player state and delivery contract in one desktop engine. A
programmatic range seek does not certify a native scrubber gesture. Desktop
Chrome and both physical iPhone browsers remain required acceptance targets.

## Acceptance matrix

Test both ordinary clicks and shared links with the same clips:

| Platform | Required cases |
|---|---|
| iPhone Safari | autoplay, slow startup, buffering, long and precision scrub, pause, unmute, background/foreground, back-forward restore, seek ranges |
| iPhone Chrome | same cases; Chrome uses WebKit but retains a separate browser lifecycle |
| Desktop Chrome | autoplay, real pointer-move control reveal, buffering, scrub, pause, keyboard focus, range seek |

For each case record media events, `readyState`, `networkState`, buffered range
ahead, `paused`, `seeking`, `currentTime`, recovery trigger, and request status.
Diagnostics must be development-only and must not create a production polling
loop.

## Related records

- [Component UI patterns](../src/components/UI-PATTERNS.md) defines the shared
  interaction rule.
- [Frontend audit](./frontend-audit.md) records the page-lifecycle and input
  findings.
- [Full-project audit](./full-project-audit-2026-08-20.md) records delivery,
  range, autoplay, and stale-state evidence.
- [Todo](./todo.md) tracks implementation and physical-device verification.
