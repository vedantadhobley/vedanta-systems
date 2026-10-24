# Legal Tender development integration

Legal Tender's internal alpha belongs in the existing Workspace at
`/workspace/legal-tender`. The route and its navigation entry are development
only. This is a bounded candidate-record explorer; it does not establish R1
release acceptance, general candidate coverage, terminal-person identity,
pooled-dollar attribution or production availability.

The private debug preview is running at
`http://vedanta-systems-dev.luv/workspace/legal-tender`. The Go reader mounts
selected exact-byte staging copies as UID/GID 1000; original permissions are
unchanged. The development BFF now has its configured backend URL. Desktop
Chromium and phone-sized WebKit pass retained-data browser checks, including
complete CITIBANK search and original Schedule A/E records. Public services are
unchanged. [TODO](./todo.md#now--legal-tender-internal-alpha) owns remaining work.

## Request and ownership boundary

```text
browser /workspace/legal-tender
  -> same-origin /api/legal-tender/v1/...
  -> existing Vite /api proxy
  -> vedanta-systems-dev-api:3001 (Express)
  -> legal-tender-dev-api:3000 over luv-dev (private Go HTTP reader)
```

The portal owns presentation and the narrow Pattern B HTTP adapter. Legal
Tender owns the selected immutable catalog, original source records, financial
policies, evidence membership and query semantics. The reader is a separate
private backend service, with no browser hostname, Caddy route or host port.
The portal adds no database peer or NATS subscription for this integration.
See the [architecture](./architecture.md#cross-project--the-data-plane) for
shared-network ownership and [workspace routing](../../../vedanta-dhobley/docs/topology.md#repos-map)
for the owning repositories.

`docker-compose.dev.yml` sets only the API container's server-side
`LEGAL_TENDER_API_URL=http://legal-tender-dev-api:3000`. The frontend uses
relative same-origin paths and receives no configured backend URL or secret.
No `VITE_*` setting is needed. The API already joins `luv-dev`.

`src/server/index.ts` mounts `/api/legal-tender` only when
`NODE_ENV` is exactly `development` and the URL is configured. Production,
other environments and missing configuration do not mount it, including when
a production process accidentally receives the URL. The URL must be an HTTP(S)
origin without credentials, path, query or fragment. This integration changes
no production Compose, nginx or Caddy declaration.

## HTTP adapter contract

The browser prefixes the source API's returned `/v1/...` paths with
`/api/legal-tender`. Source paths in JSON remain unchanged. The adapter accepts
only GET and the following source route families. Each path segment must be
literal letters, digits, underscores or hyphens; cycles contain four digits
and receipt ordinals are positive canonical decimal integers.

| Source path after `/v1/candidates` | Query keys |
|---|---|
| none: catalog | none |
| `/{candidate}/cycles/{cycle}/funding/{view}` | none |
| `/{candidate}/cycles/{cycle}/funding/{view}/evidence/{kind}` | `limit`, `cursor` |
| `/{candidate}/cycles/{cycle}/funding/{view}/receipts/{committee}` | `limit`, `cursor` |
| `/{candidate}/cycles/{cycle}/funding/{view}/receipts/{committee}/search` | `name`, `limit`, `cursor` |
| `/{candidate}/cycles/{cycle}/funding/{view}/receipts/{committee}/{ordinal}` | none |
| `/{candidate}/cycles/{cycle}/funding/{view}/receipts/{committee}/{ordinal}/references` | none |
| `/{candidate}/cycles/{cycle}/funding/{view}/outside-spending/{interpretation}/record` | none |

The Go reader's legacy `/{candidate}/funding/{view}` orientation and
`/{candidate}/funding/{view}/evidence/{kind}` aliases are also allowlisted,
with the same query restrictions. New navigation uses cycle-qualified paths.
No health, write, trigger, admin or arbitrary upstream path is exposed.

The adapter rejects unknown, repeated, empty or malformed query parameters and
request targets above 4,096 characters. Go validates query values, cursor pins,
selected candidate/cycle/view membership and source access. The adapter
preserves accepted query bytes and does not normalize names or interpret
cursor contents. Raw path validation rejects traversal, encoded separators,
backslashes and duplicate slashes before URL resolution.

Successful and source-error JSON bodies pass through as bytes with their
original status. The adapter never parses or reserializes them: money and
ordinals may exceed JavaScript's safe integer range. Browser decoding must
preserve those values before rendering. Navigation, unavailable domains,
conflicts and incomplete search continuation retain the source's meaning;
an empty continuing page is not a complete search.

The complete body must fit within 1 MiB before the adapter sends it. The
upstream deadline is 20 seconds and covers headers and body reads; browser
disconnection cancels the upstream request. Redirects are not followed and
non-JSON responses are rejected. Transport, partial-read and size failures
return generic 502 JSON; a deadline returns generic 504 JSON. Error bodies do
not include backend URLs, filesystem paths or exceptions. Source JSON errors
retain their original non-success status. Nothing is cached or replaced with
an empty success. Responses set `Cache-Control: no-store` and
`X-Content-Type-Options: nosniff`; only bounded numeric `Retry-After` values
are copied. Browser cookies/authorization and arbitrary upstream headers are
not forwarded.

## Validation and acceptance

Run the offline HTTP adapter tests in the existing API container:

```sh
docker exec vedanta-systems-dev-api node --import tsx --test src/server/routes/legal-tender.test.ts
```

They exercise fixed routing, query restrictions, raw money/ordinal bytes,
source-error statuses, production disabling, redirect/header isolation,
bounded reads, failed streams, timeouts, cancellation and absence of stale
fallbacks. The mock upstream is local to each test; no selected source corpus,
model endpoint or production service is used.

Browser and selected-reader acceptance must cover candidate/cycle selection,
orientation, evidence continuation, receipts and literal-name search, complete
original records, reported-reference drilldown and original outside-spending
records. Check unavailable domains and incomplete empty pages explicitly.
Keep campaign receipts and outside spending separate; reported conduit
associations and reference navigation add no second amount. Record live
results before marking that acceptance complete.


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
