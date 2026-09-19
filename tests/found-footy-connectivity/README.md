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
