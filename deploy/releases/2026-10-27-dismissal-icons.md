# Producer-owned dismissal icons — 2026-10-27

## Release

Frontend source: `c0a3cc3549b01d4f74e7454422994d92a8ba288b` on
`release/2026-10-27-dismissal-icons`. This is the isolated cherry-pick of
development commit `34b3685` onto the deployed `9fec751` baseline. Unfinished
route, shell, and scrollbar work remains development-only.

- Image/tag: `vedanta-systems-frontend:c0a3cc3`.
- Running image: `sha256:992e0eccea34330ca969d49f20f3214af0bf0ca81f034d64b848fde24b246bff`.
- OCI revision label matches the full source commit.
- Frontend started: `2026-10-27T08:21:43.247220283Z`.
- Public module: `/assets/index-CPcvwRVC.js`.
- Public/image module SHA-256:
  `922707f64dbbc51193e4ae1842b0fc046075c5b52cd87d50a1786e228d01c177`.

**Status:** deployed and public browser-verified. No upstream push performed.

## Contract and rollout

Only red-card events with exact `presentation.dismissal_type: second_yellow`
show a yellow card behind the foreground red card. Missing, null,
`unspecified`, and unknown values show one red card. Non-card events receive
no card icon. Visible and accessible text remains the producer's label.
See the [consumer contract](../../docs/found-footy-live-data.md#fixture-contract).

Before consumer deployment, Found Footy's API was verified running
`0c6a8837857c90df7ddb24061724d283f5892ad4`; its REST events contained the
additive field. The existing BFF already forwards the complete presentation
object. Its optional TypeScript declaration does not require a runtime rebuild.
The BFF remains on `9fec751`, with its October 18 container unchanged.

Built the frontend from a clean Git archive of the isolated release commit.
The production TypeScript/Vite build, Compose validation, and isolated nginx
configuration test passed. Preserved the old frontend image, then recreated
only `frontend` with `--no-deps --no-build`. Live nginx validation passed.
Found Footy API, BFF, NATS, and Caddy retained their container identities/start
times. No database, schema, NATS/SSE, deployment declaration, or credential
change was needed.

## Verification and limits

- Type-check and new-component lint passed.
- BFF/live suites passed (48 tests; one optional real-NATS test skipped).
  After consolidating the endpoint test matrix, all three new cases passed
  again. Coverage includes snapshot, search, targeted reads/replacements,
  unknown fields, and missing-parent recovery with a newer correction.
- [Browser regression](../../tests/found-footy-dismissal.mjs) passed against
  dev and the exact public production bundle in Chromium and mobile WebKit.
  It checks labels/accessibility, yellow-up/left geometry and foreground red,
  fallback values, non-card controls, and event/fixture updates without extra
  snapshots, SSE restarts, navigation, or disclosure resets.
- Public portal, health, bundle, and fixture snapshot returned HTTP 200.
  Public bundle bytes matched the image. All 771 events in the observed
  public snapshot preserved `dismissal_type`.
- New frontend had zero restarts and no OOM flag at acceptance.

Browser cases control browser-local REST/SSE data; they do not claim a
naturally occurring second-yellow correction was observed during rollout.
Physical-iPhone testing and a full lifecycle matrix were not repeated.
Repository-wide lint debt was not addressed. Existing tabs need a reload
to obtain this frontend bundle.

## Rollback

Preserved image: `vedanta-systems-frontend:pre-dismissal-20261027`,
`sha256:87c2babe9773788e200a089451554eb54b76edcb764b5e1b47da568e1a4c19a2`.

If rollback is authorized, retag that image to
`vedanta-systems-prod-frontend:latest`, recreate only `frontend` with
`--no-deps --no-build`, and repeat public health/asset checks. No BFF or
Found Footy rollback is needed for this additive field.
