# Found Footy connectivity browser acceptance

This deterministic check runs against the normal dev frontend and its real SSE
endpoint while intercepting the fixture snapshot with a controlled public
contract. It verifies in desktop Chromium and mobile-sized WebKit that:

- one route-owned stream survives date navigation;
- date navigation filters the retained fixture window without another REST
  snapshot;
- opening and closing a video does not touch live-data connectivity;
- a combined visibility, page-cache, and online wake burst creates one stream
  and one recovery snapshot; and
- playing carryover remains visible on today and its kickoff date.

The [video URL scenarios](./video-url.mjs) verify local/current,
local/historical, shared, and removed historical-share dismissal in both
engines. Close button, Escape, and
backdrop remove `v` and `s` without changing selection, disclosure, scroll,
Router metadata, history length, or connectivity. Recovery retains the mounted
source context without reopening the player; repeated opens clean up again,
Back/Forward restores the cleaned entry, and reload enters the clean date
without fetching the old target. Calendar coverage also checks cleanup after
midnight, when the selected day requires an explicit historical `d`.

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

Recovery scenarios wait for native initial `pageshow` and provider stream
registration before advancing the controlled clock and recording their
interaction baseline. This excludes late page-load recovery and ensures React
has registered its initial snapshot timer. A late page-load recovery must not
be attributed to input/button focus. Failures include lifecycle signals
alongside snapshot diagnostics.

The FF-105 scenarios also control clock, REST responses, and stream delivery.
Desktop Chromium and mobile-sized WebKit cover:

- failed initial load and failed wake recovery followed by successful retry;
- healthy heartbeats, backend-health messages, and inline clock updates that
  do not discharge the full-window recovery obligation;
- exact 1/2/4/8/16/30-second retry delays, a sustained 30-second cap, and no
  continued retry or SSE churn after success;
- hidden/offline suspension and prompt recovery on resume;
- superseded in-flight reads, coalesced reconnect signals, and rejection of a
  stale response even when the test transport ignores cancellation;
- concurrent live-message replay over an older snapshot and the 15-second
  request timeout; and
- route exit with a scheduled retry or a late in-flight response.

The October 10 source regressions additionally cover:

- window focus and document resume without a visibility change or match update;
- direct snapshot recovery even if a resumed stream has no connection marker;
- freeze suspension, coalesced resume/restore/online/focus, and focus-only
  recovery without restarting healthy SSE;
- hidden/offline suppression, element-focus exclusion, failed foreground-read
  retry, and removal of foreground listeners after route exit; and
- a final alone or with a third-place match locking only its competition open,
  normal fixture/event disclosure, and no inference from a `Final` text label
  or a final on another selected date.

These foreground/finals corrections passed the complete source/dev suite in
desktop Chromium and mobile-sized WebKit on October 10. Type-checking, focused
consumer tests, and the production image build also passed. Frontend `dd2775b`
is deployed; the public acceptance matrix passes in both engines. See
[the rollout record](../../deploy/releases/2026-10-10-foreground-finals.md).
The browser checks use synthetic lifecycle signals; actual
installed-app iPhone behavior remains a separate acceptance step. Event targets follow the
[Chrome lifecycle documentation](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)
and [window-focus documentation](https://developer.mozilla.org/en-US/docs/Web/API/Window/focus_event).

These are deterministic engine checks, not physical-iPhone acceptance. The
calendar and FF-105 fixes are deployed in frontend `c2807d5` on October 9. See
[the rollout record](../../deploy/releases/2026-10-09-calendar-retry.md) and
[the retry contract](../../docs/found-footy-live-data.md#ff-105--retry-failed-recovery-snapshots).

Build the pinned Playwright image through `tests/btop-browser/build.sh`, keep the
normal dev frontend/API running, then run:

```sh
docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps browsers
```

The runner creates no frontend, API, broker, or persistent state. It uses the
same browser image as the existing btop acceptance suite; the two products keep
separate stream and recovery contracts.

## Search request ownership

The [search scenarios](./search.mjs) use the real dev frontend, existing calendar
fixtures with producer-owned `search_match` provenance, controlled clock/SSE,
and held search responses. Desktop Chromium and mobile-sized WebKit cover:

- native fetch cancellation and an older response finishing last when transport
  deliberately ignores its abort signal;
- immediate query invalidation during the 300ms debounce, including stale
  successes and failures that must not clear the newer query's loading state;
- clearing the query or exiting/re-entering search while an old request remains
  in flight, without reviving its rows, count, loading, or failure handling;
- a current-query failure that must not reveal the previous query's rows; and
- route exit cancelling both a pending debounce and a running request, including
  a late response from transport that ignores cancellation.

Run just these cases against the existing dev ingress:

```sh
docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
  -e FOOTY_BROWSER_URL=http://vedanta-systems-dev.luv/workspace/found-footy \
  --entrypoint node browsers /app/tests/found-footy-connectivity/search.mjs
```

Use the same URL override for the complete suite when Vite rejects the runner's
default Docker hostname. These checks do not add frontend search matching,
wake revalidation, error/freshness UI, or physical-device acceptance.

## Live SSE and REST recovery

`live-recovery.mjs` uses the real page, public SSE, and successful REST reads.
After wake, only the test browser's next five snapshot responses become HTTP
502. The real stream must deliver a heartbeat while recovery remains pending;
the next REST snapshot must succeed without a page reload or SSE restart.
The selected historical date must stay selected, and successful recovery must
stop retries. No production service or application data is changed.

Run it against the deployed bundle:

```sh
docker compose -f docker-compose.found-footy-browser-test.yml run --rm --no-deps \
  -e FOOTY_BROWSER_URL=https://vedanta.systems/workspace/found-footy \
  -e FOOTY_EXPECTED_BUNDLE=/assets/<deployed-index-bundle>.js \
  --entrypoint node browsers /app/tests/found-footy-connectivity/live-recovery.mjs
```

To run the complete deterministic suite against production, use the same URL
override with the default entrypoint. Its calendar and recovery scenarios
control browser clock/REST/SSE; the initial lifecycle cases use real SSE.

The complete suite and real-SSE/REST recovery check passed against deployed
`c2807d5` on October 9 in desktop Chromium and mobile-sized WebKit. The
[release record](../../deploy/releases/2026-10-09-calendar-retry.md) owns public
verification and physical-device follow-ups.

The October 10 public matrix passes against `dd2775b` in both engines:
lifecycle/finals/calendar cases passed through the complete-suite runner;
all recovery cases passed in separate per-engine runs after correcting the
startup races described above. Real-SSE/REST recovery also passed against
`/assets/index-CCXRCPZ0.js`. The
[foreground/finals release record](../../deploy/releases/2026-10-10-foreground-finals.md)
records the initial harness failures, final verification, and physical-device
follow-up. No production runtime change followed deployment.

The 2026-09-18 production rollout ran the same suite against the public
`46b8e4c` bundle and real production SSE endpoint, while retaining the
deterministic intercepted fixture window. Desktop Chromium and mobile-sized
WebKit both passed. See the
[deployment record](../../deploy/INFRA-NOTES.md#10-found-footy-route-owned-connectivity-rollout--2026-09-18).
