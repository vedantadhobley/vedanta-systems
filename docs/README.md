# Documentation

Use this index to route project work before searching the full docs tree.

- [Architecture](./architecture.md) — request paths, service boundaries,
  networks, and project integration patterns.
- [btop integration](./btop.md) — legacy and target deployment, private
  exporter boundary, control-plane relay, NATS frames, and browser SSE.
- [btop source and profile](./btop-source.md) — source authority,
  public-display configuration, legacy patch history, and the Strix Halo
  utilization gap.
- [btop browser acceptance](./btop-browser-acceptance.md) — frame-based
  freshness, browser tests on the real dev page, and physical-device gates.
- [btop recovery](./btop-recovery.md) — physical-port profiles, restart
  supervision, queue-free consumption, and bounded fault acceptance.
- [btop production cutover](./btop-production.md) — approved retirement of the
  legacy path, release verification, and verified nested-source archive recovery.
- [Decisions](./decisions.md) — append-only record of choices that have
  landed and should not be silently revisited.
- [Design language](./design.md) — living visual brief, confirmed product
  requirements, working directions, references, and open questions.
- [Interface design system](./design-system.md) — working two-plane contract
  for crisp containers, phosphor data, composite controls, and reusable
  primitives.
- [Adopted interaction principles](./interaction-principles.md) — selected
  Apple HIG principles translated into web-specific component acceptance;
  not an Apple visual theme or a claim of current compliance.
- [Found Footy timezone behavior](./found-footy-timezone.md) — fixture
  visibility and timezone-aware navigation behavior.
- [Found Footy live data](./found-footy-live-data.md) — targeted NATS/SSE/REST
  lifecycle, calendar selection, snapshot recovery including FF-105, bounded
  diagnostics, and deployed FF-085/FF-086 verification.
- [Found Footy media playback](./found-footy-media.md) — delivery path,
  autoplay and buffering states, native-control ownership, iOS scrubbing risks,
  and the physical-device acceptance matrix.
- [Plans](./plans/README.md) — routing index for active and historical plans.
- [Frontend re-foundation](./plans/frontend-refoundation.md) — active runtime,
  component-system, accessibility, and route-migration plan.
- [Frontend shell and layout stability](./plans/frontend-shell.md) — active
  viewport, scroll-owner, safe-area, bottom-navigation, and structural-handoff
  contract.
- [Frontend visual exploration log](./plans/frontend-redesign.md) — rejected
  shell studies and the instrument workbench record; not the active plan.
- [Frontend audit](./frontend-audit.md) — 2026-08-19 runtime, input,
  responsive, accessibility, lifecycle, and animation findings.
- [Full-project audit](./full-project-audit-2026-08-20.md) — dated frontend,
  BFF, security, infrastructure, dependency, runtime, and documentation
  findings with remediation order.
- [Ports](./ports.md) — host-port assignments and exceptions.
- [Projected data rendering research](./projected-data-rendering.md) — radial
  scattering, bloom, persistence, React integration, and candidate GPU
  renderers for the rear data plane.
- [Todo](./todo.md) — active work, deferred cleanup, and unresolved choices.
- [Deployment notes](../deploy/INFRA-NOTES.md) — this project's ingress,
  environment, bring-up, and verification pointers.
- [Component UI patterns](../src/components/UI-PATTERNS.md) — current reusable
  interaction contracts, including video autoplay and input modality.
