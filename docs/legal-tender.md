# Legal Tender frontend handoff

The Legal Tender portal integration is withdrawn. The source frontend has no
Legal Tender route, navigation entry or lazy import, and Express has no
`/api/legal-tender` mount. Development Compose no longer configures
`LEGAL_TENDER_API_URL`. The former URL uses the portal's ordinary unknown-path
fallback and displays no Legal Tender entry.

Legal Tender owns a standalone development viewer in its own repository. That
viewer is a backend inspection tool. Vedanta assigns product-interface design
to the dedicated frontend agent; the earlier portal debug screen was provisional
reference code, not an accepted product interface. The
[deferred frontend task](./todo.md#deferred--legal-tender-product-frontend)
requires a new scope and transport decision before portal integration resumes.

## Ownership for future product work

Legal Tender remains the authority for source records, financial results,
evidence qualification, search results and continuation. Browser code owns
display and interaction. A future portal adapter would own transport under the
[Pattern B boundary](./architecture.md#cross-project--the-data-plane).
Preserve exact money and source ordinals, selected view pins, unavailable and
incomplete evidence, and separate campaign receipts from outside spending.
Reported conduit associations and reference navigation add no second amount.

This source change does not alter production declarations, Caddy routing or
Legal Tender's reader service. Existing development containers are not recreated
to remove their old environment. The absence of the Express mount makes that
retained URL inert. Current runtime and viewer details belong in Legal Tender's
owning repository, routed through the
[workspace repository map](../../../vedanta-dhobley/docs/topology.md#repos-map).

## Withdrawn portal preview

On 2026-10-24, the debug screen used `/workspace/legal-tender` in the existing
development portal. Its same-origin `/api/legal-tender/v1/...` adapter forwarded
bounded GET requests to the private Go reader at `legal-tender-dev-api:3000`
over `luv-dev`. The adapter preserved raw JSON bytes, source error statuses and
read-only route restrictions. It added no database peer or NATS subscription.
That route, adapter and their test-only browser setup are removed from source.

The checkpoint below is historical acceptance evidence for that withdrawn
preview. It establishes no current portal availability, R1 release acceptance,
general candidate coverage, terminal-person identity, pooled attribution or
production deployment. Saved investigations and private-release operations
remain with Legal Tender rather than this portal's backlog.

## Withdrawal verification — 2026-10-24

TypeScript/Vite build, scoped source lint, development Compose validation and
changed-document file links pass. Chromium desktop and phone-sized WebKit checked
`/workspace`, the former route and a nested former-route URL. All show no Legal
Tender entry, request no removed module/API and raise no page error. The normal
development origin returns 404 for `/api/legal-tender/v1/candidates`; the BFF
health endpoint remains 200. These checks used existing development services
without recreating them. Physical-device acceptance is not claimed.

## Private preview checkpoint — 2026-10-24

The bounded browser matrix passed 60 actions at 1440×900 and 390×844. It verified
exact catalog/view pins, eight complete CITIBANK matches, all original fields
against API responses, source reference boundaries, unavailable/empty domains,
manual error retry, focus restoration and no horizontal overflow. An incomplete
empty continuation is explicitly a browser-local fixture, not a real-corpus
positive. Found Footy and btop smoke checks passed without unexpected errors.
Native candidate/cycle/committee selects declare a dark color scheme after
WebKit screenshot review. Full TypeScript/Vite build passes.

Private artifacts are retained in Legal Tender's data root under
`dumps/audits/fec/candidate-portal/2026-10-24/browser-03` and `browser-04-visual`;
`browser-05-visual` passes the final native-select check after a timeout in
`browser-04-visual`; `preview-01` retains source/validation/runtime evidence. The first two browser
attempts record harness hostname/locator failures before correction. These
checks establish a usable debug preview, not physical-device acceptance, saved
investigations, release operations or terminal-source qualification.
