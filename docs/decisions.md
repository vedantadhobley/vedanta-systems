# Decisions

Append-only log of architectural decisions for vedanta-systems.
Current-period entries are below; earlier entries are preserved in the
[decision archive](./decisions/README.md). Newest at the bottom. Each entry: date · short title · context ·
decision · consequences. When a decision is later reversed, *add a
new entry* — never edit history in place.

Entries preserve their recorded context, including superseded source-only
stages. They are not current deployment status. Use the
[release index](../deploy/releases/README.md) for deployed evidence and the
[documentation index](./README.md) for current behavior owners.

---

## 2026-11-17 — preserve missing precision and bound the player viewport

Accept nullable event minutes and named actors without numeric IDs, retaining
strict team/fixture identity. Preserve producer period/state, omit unknown clock
text, and ignore confirmation counters in the clean model; retain the producer's
counter only as a wire extra for old tabs during consumer rollout. Replace
retained targets in place without sorting; removed targets get a separate
historical section rather than an invented timeline position. The
[live-data contract](./found-footy-live-data.md#fixture-contract) owns the details.

Give the player one CSS viewport budget for metadata and uncropped media;
rotation changes geometry, not playback or navigation. Native fullscreen stays
browser-owned. The [media contract](./found-footy-media.md#viewport-bounded-player-sourcedev)
owns layout and acceptance. Both changes are source/dev only pending rollout.

## 2026-11-17 — request fullscreen on playing phone rotation

Supersede the CSS-only player choice above: physical portrait-to-landscape
rotation of playing touch-device video requests native fullscreen. Keep a
full-viewport uncropped inline fallback and explicit gesture retry when the
browser blocks entry. Never force playback or treat desktop resizing as rotation.
The [media contract](./found-footy-media.md#viewport-bounded-player-sourcedev)
owns policy and physical-phone acceptance. Source/dev only; not a deployment.

## 2026-11-30 — defer Found Footy casting

Document and table AirPlay/Google Cast rather than expanding the current player
slice. Preserve the proposed distinction between modal visibility, selected clip
and output-session lifetime for later review; it is not a finalized cross-site
player architecture. The [media guide](./found-footy-media.md#casting-deferred)
owns the proposal and platform limits. Discuss fullscreen/landscape behavior
separately; this decision authorizes no casting runtime change or deployment.

## 2026-11-30 — evaluate landscape fullscreen on playback start

Use the same guarded entry policy for playback starting/resuming already
landscape and for rotation during playback. Attempt once per clip and landscape
visit so buffering, rejected entry and deliberate native exit do not repeatedly
reopen fullscreen. Manual retry remains explicit; portrait return/new clip
re-arms automatic entry. Preserve playback, media identity and navigation.
The [media guide](./found-footy-media.md#viewport-bounded-player-sourcedev) owns
the source/dev behavior. Motion sensors and overriding OS rotation lock are not
part of this slice; deployment and physical-phone acceptance remain separate.

## 2026-12-29 · Keep hardware monitoring private

Public readers need access to Found Footy. Only the operator needs live
hardware data. Keep the existing private development viewer during the
move. [Exclude monitoring](./btop.md#publication-boundary) from the public
build, production API and nginx routing. This covers cached clients and
protects against an accidental inventory setting. Retain the shared
exporters, relays and Found Footy event delivery.

## 2026-12-30 — use one Found Footy subject set per host

Separate brokers on luv and joi isolate the two deployments. Subscribe
once to the [local live feed](./found-footy-live-data.md#message-routing)
and check the producer stamp and envelope subject. Roll the producer,
subscriber and broker policy together. Keeping both subject sets active
would duplicate REST reads and browser updates.
