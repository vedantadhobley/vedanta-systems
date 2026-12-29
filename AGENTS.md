# Vedanta Systems — Agent Context

`vedanta.systems` is the public portal for Workspace and Found Footy.
Keep hardware monitoring private. This repo owns the React frontend and Express
BFF. Workspace ingress, node deployment, and producers have other owners.
About/resume, Spin Cycle, and Long Exposure are outside the supported frontend
scope. Their dormant source, backend integrations, and data remain intact;
removing navigation is not permission to delete them. Photos is planned, with
no agreed content, storage, or upload contract. Legal Tender uses its own
development viewer; its portal integration is withdrawn. The dedicated frontend
agent owns any future product interface with Vedanta. The
[Legal Tender handoff](./docs/legal-tender.md) and
[architecture](./docs/architecture.md#frontend-runtime) own these boundaries.

Read [the documentation index](./docs/README.md) before searching the docs.
Workspace-wide rules and cross-project routing live in
[dhobley](../../vedanta-dhobley/AGENTS.md); read its
[topology](../../vedanta-dhobley/docs/topology.md) before infrastructure work.

## Documentation owners

- [Architecture](./docs/architecture.md) — request paths, integration boundaries,
  networks, and source entry points.
- [Found Footy live data](./docs/found-footy-live-data.md) — REST/NATS/SSE,
  ordering, targeted recovery, and selected/current dates.
- [Found Footy timezone scope](./docs/found-footy-timezone.md) — visibility,
  navigable dates, and carryover.
- [Found Footy media](./docs/found-footy-media.md) — playback, retained shares,
  overlay entry/dismissal, and browser-history behavior.
- [Legal Tender](./docs/legal-tender.md) — withdrawn portal integration,
  frontend ownership and historical preview evidence.
- [btop](./docs/btop.md) — telemetry transport; its linked source, recovery,
  production, and browser-acceptance docs own the detailed evidence.
- [Frontend re-foundation](./docs/plans/frontend-refoundation.md) — migration
  order and route/component ownership; the
  [shell plan](./docs/plans/frontend-shell.md) owns viewport and layout stability.
- [Design brief](./docs/design.md) and [design system](./docs/design-system.md) —
  visual constraints and exploration, not permission to apply unfinished design.
- [Release records](./deploy/releases/README.md) — deployed identities,
  verification limits, and rollback. Do not keep a second release ledger here.
- [Decisions](./docs/decisions.md) — rationale; [TODO](./docs/todo.md) —
  unfinished work. Dated audits and archives are evidence, not current status.

Visual/component re-foundation remains paused until the design is ready.
Correctness and neutral runtime/shell work can proceed independently.
Existing code and Claude artifacts are references, not design authority.

## Run and request paths

```sh
docker compose -f docker-compose.dev.yml up -d --build
docker compose -f docker-compose.yml up -d --build
```

These are full-stack bring-up commands. For an approved frontend-only release,
build the exact commit and recreate only `frontend` with `--no-deps`; do not
restart the API by habit. Follow the [deployment runbook](./deploy/INFRA-NOTES.md).

- Public: <https://vedanta.systems>.
- Dev frontend: `http://vedanta-systems-dev.<base-domain>/`.
- Dev API: `http://vedanta-systems-dev-api.<base-domain>/api/health`.

Production is Cloudflare Tunnel → workspace Caddy → in-container nginx →
static SPA or Express. Caddy owns hostname/edge routing; nginx owns application
paths, crawler handoff, SSE, ranges, and public webhook blocking. They are not
redundant. Dev uses Vite's `/api` proxy to `vedanta-systems-dev-api:3001`, not
nginx. Do not add host HTTP ports. The bare frontend container name is the
workspace's documented naming exception.

## Implementation boundaries

- React 18, TypeScript, Vite, Tailwind, and shadcn/Radix-derived components are
  the current stack. Retain React during progressive re-foundation.
- Express entry: `src/server/index.ts`; project routers:
  `src/server/routes/`. Route composition: `src/App.tsx`.
- New project integrations use Pattern B: HTTP to the project's own API.
  Do not add direct database peers. Spin Cycle and Long Exposure backend
  integrations retain their documented Pattern-A boundaries unchanged; their
  modernization is not active work.
- Legal Tender development work stays in its owning repository. Do not restore
  its portal route or BFF adapter without a frontend integration decision. The
  dedicated frontend agent owns product design with Vedanta.
- Found Footy owns football meaning. The BFF preserves its public projection
  and handles transport/recovery; React owns display, timezone grouping,
  explicit-field sorting, disclosure, and browser lifecycle. Use the topic
  contracts rather than duplicating provider-code interpretation.
- New routes get route-owned providers and lazy surfaces. Do not add global
  providers or share a connection framework without a concrete requirement.
- GitHub contributions use the fixed-user server route and server-only
  `GITHUB_TOKEN`. Never put a secret in `VITE_*` config.
- Write/refresh/trigger routes require authorization or an internal network
  boundary in Express and blocking of their full public path family in nginx.
  Exact nginx locations alone do not cover Express trailing-slash variants.
- Garage must remain resolvable as `garage` on Found Footy's shared environment
  network for presigned media redirects. Do not replace media resources with
  HTML redirects.
- Dependency installs run inside the existing dev container. Edit the manifest
  for dependency changes; preserve the project's Docker-first workflow.

## btop ownership and safeguards

Btop C++ hardware/public-display changes belong in
`~/workspace/btop/vedanta-profiles`. Control owns exporter packaging,
private HTTP/SSE collection, Core NATS publication, and node deployment.
This repo owns only the BFF and browser. Keep the viewer and NATS subscription
on the private dev surface only. Preserve the production nginx denial and
[check both layers](./docs/btop.md#publication-boundary) before release.

The retired embedded `btop/` source is archived; do not restore it as a build
input. Preserve Control's live bind-mounted worktree until its owning migration.
Use the existing dev frontend for previews; do not create another UI container
or hostname. See [btop browser acceptance](./docs/btop-browser-acceptance.md).

NATS authentication is deferred to joi's production transition under the
[workspace decision](../../vedanta-dhobley/docs/decisions/2026-09-10-defer-nats-authentication.md).
Keep credential support, but leave live credentials unset until a coordinated
broker/client rollout. An inventory allowlist is not publisher authentication.

## Knowledge placement

Keep this front door durable and short. Topic docs own behavior; decisions
explain choices; release records preserve deployment evidence; TODO holds only
unfinished work. Link to the owner instead of repeating its rules or status.
Older decisions and completed checklists remain reachable through their indexes.

Project facts do not belong in agent auto-memory. Cross-project preferences,
topology, and conventions belong in dhobley or the owning workspace repo,
not in hidden project-local rules. Do not edit agent-facing home-directory
symlink targets.
