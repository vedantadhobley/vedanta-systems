# Found Footy connectivity browser acceptance

This deterministic check runs against the normal dev frontend and its real SSE
endpoint while intercepting the fixture snapshot with a controlled public
contract. It verifies in desktop Chromium and mobile-sized WebKit that:

- one route-owned stream survives live-to-pinned date navigation;
- date navigation filters the retained fixture window without another REST
  snapshot;
- opening and closing a video does not touch live-data connectivity;
- a combined visibility, page-cache, and online wake burst creates one stream
  and one recovery snapshot; and
- playing carryover remains visible on today and its kickoff date.

The calendar scenarios use the same frontend with a controlled clock, REST
responses, and stream delivery. Desktop Chromium and mobile-sized WebKit cover:

- local and UTC midnight without an incoming match message;
- unchanged selected dates and disclosures while the today check/arrow updates;
- a selected future day gaining the check and playing carryover at midnight;
- ten-minute sleep across midnight with a suspended clock, one replacement
  stream, and one snapshot that catches up before any match message;
- deliberate Today navigation, recent-first carryover removal on finish,
  Back/Forward, and local video overlay behavior; and
- ordinary reload versus explicit historical/retained-share reload and recovery.

These are deterministic engine checks, not physical-iPhone acceptance. The
calendar fix is in source, not production. FF-105 (failed snapshot retry while
SSE remains healthy) is separate open work in
[the live-data contract](../../docs/found-footy-live-data.md#ff-105--failed-snapshot-recovery-remains-open).

Build the pinned Playwright image through `tests/btop-browser/build.sh`, keep the
normal dev frontend/API running, then run:

```sh
docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps browsers
```

The runner creates no frontend, API, broker, or persistent state. It uses the
same browser image as the existing btop acceptance suite; the two products keep
separate stream and recovery contracts.

The 2026-09-18 production rollout ran the same suite against the public
`46b8e4c` bundle and real production SSE endpoint, while retaining the
deterministic intercepted fixture window. Desktop Chromium and mobile-sized
WebKit both passed. See the
[deployment record](../../deploy/INFRA-NOTES.md#10-found-footy-route-owned-connectivity-rollout--2026-09-18).
