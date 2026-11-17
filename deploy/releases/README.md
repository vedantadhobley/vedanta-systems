# Release records

These records own deployed source/image identities, verification evidence,
limitations, and rollback. A dated record is not a claim that its image is
still running. Verify live state before an operation. Current behavior belongs
in the [topic documentation](../../docs/README.md); deployment procedure belongs
in the [infrastructure runbook](../INFRA-NOTES.md).

The latest recorded frontend and BFF deployments both use source `0361595`:
[November 17 frontend](./2026-11-17-nullable-frontend.md) and its preceding
[BFF stage](./2026-11-17-nullable-bff.md). Old-client handling and native producer
enablement remain separate gates. Development shell changes are excluded.

- [November 17 — matching nullable-event frontend](./2026-11-17-nullable-frontend.md) —
  scoped frontend rollout, public browser acceptance and rollback compatibility.
- [November 17 — nullable-event BFF](./2026-11-17-nullable-bff.md) —
  BFF-only compatibility rollout; frontend and native producer remain gated.
- [October 27 — producer-owned dismissal icons](./2026-10-27-dismissal-icons.md) —
  frontend-only stacked second-yellow cards; additive transport preserved.
- [October 18 — stable goal-score layout](./2026-10-18-goal-score-layout.md) —
  frontend/BFF unknown-score rendering, shared card formatting, and public checks.
- [October 15 — video URL cleanup](./2026-10-15-video-url-cleanup.md) —
  frontend-only dismissal/history cleanup and public browser verification.
- [October 10 — foreground recovery and finals](./2026-10-10-foreground-finals.md) —
  focus/resume recovery and final/third-place disclosure.
- [October 9 — calendar and snapshot retry](./2026-10-09-calendar-retry.md) —
  stable selected dates and recovery retries independent of SSE health.
- [September rollouts](./2026-09-rollouts.md) — control feedback, schedule,
  public presentation, route-owned connectivity, and typed share cards.
- [September 8 — event-update cutover](./2026-09-08-event-update.md) — preserved
  pre/post-rollout evidence and the outstanding natural-delivery limit.
- [btop production record](../../docs/btop-production.md) — telemetry cutover,
  retired-source recovery, and verification limits.
