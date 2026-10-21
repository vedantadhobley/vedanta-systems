# Design language — living brief

This document preserves Vedanta's intent, current design hypotheses,
and the constraints that visual work must satisfy. It is a working
brief, not a style bible. Vedanta's current judgment and evidence from
using the site take precedence over this document, earlier prototypes,
and the existing implementation.

Keep the current visual design. The
[two-plane interface design system](./design-system.md) remains an exploration
direction: crisp containers at the screen surface, with luminous data beneath
them. The next study should prioritize stepped expansion and structural
handoff, with subtle fuzzy or emissive text optional. Expensive rays, light
tracing, or a complete projected-light renderer are not prerequisites. Visual
implementation remains paused. Neutral shell work may continue to enforce
viewport, safe-area, scrolling, and transition correctness.

The [frontend re-foundation plan](./plans/frontend-refoundation.md) governs
how this language lands with live-data correctness, input, accessibility, and
route ownership. Visual and runtime work are one migration, not parallel
rewrites that must be reconciled later.

The Claude artifact linked below is a historical reference. It contains
the first implemented `pop → pop → pop` system-reveal study and other
useful visual ideas. It is not a specification, and neither the artifact
nor code generated in this repository is authoritative merely because it
already exists:
<https://claude.ai/code/artifact/8903c2a7-8c60-4082-8575-31a9e3894d11>

## Confirmed product requirements

These are the standards against which an exploration succeeds or fails:

1. **Visual clarity.** Information hierarchy, text, state, and controls
   remain immediately legible. Atmosphere cannot obscure meaning.
2. **Immediate response.** Input changes application state without
   waiting for decorative motion. Emitted light may decay after the
   interface has already responded.
3. **Clean restraint.** The composition stays sparse, deliberate, and
   free of ornamental noise. Phosphor is a material language, not a
   filter applied at maximum intensity to every surface.
4. **Desktop and mobile fluency.** Neither layout is a reduced version of
   the other. Navigation and controls must remain obvious and comfortable
   on both. Shared semantics do not require identical mechanics: hover and
   real pointer movement may expose information on a mouse, while touch needs
   deliberate tap targets and must keep ordinary gestures free of side effects.
   Hybrid devices follow the active input instead of a user-agent or viewport
   classification.
5. **Operational usefulness.** The portal is an instrument Vedanta uses,
   not only a portfolio visitors observe. Live and historical data remain
   fast, accurate, and easy to inspect. The two live btop surfaces are a
   primary part of the product, not secondary decoration or a status-card
   summary that a redesign may abstract away.
6. **Continuity.** A route recovers its authoritative state after sleep,
   reconnect, page restoration, midnight, and timezone changes without a full
   page reload. Decorative continuity never substitutes for data freshness.
7. **Atmosphere.** The interface should feel like precise projected light
   behind a physical foreground mask: sharp focus-free cores, controlled
   bloom, fast phosphor-like excitation, and a quieter afterglow. Phosphor is
   a temporal response model, not a mandate to simulate CRT texture.
8. **Color restraint.** Start shared components with pure black, white
   container strokes, and white/lavender data. Do not invent semantic hues as
   part of a prototype. Add a color only when a real instrument needs the
   distinction and Vedanta has reviewed it. Existing data-rich instruments
   such as btop keep the colors that make their data useful.

## How to read the rest of this document

- **Confirmed requirements** are the constraints above.
- **Working directions** describe the strongest current hypothesis. They
  are expected to change when a prototype or real use contradicts them.
- **References** provide vocabulary and mood. They do not decide the UI.
- **Existing code** is evidence about behavior and hard-won interaction
  details, not a visual precedent that must be copied.

---

## The origin image

The whole site grew from one prompt Vedanta wrote:

> *A terminal above a layer of fog, a lone corporate developer in an
> empty office doing illicit R&D after hours, as the lights in the
> street far below scatter in the clouds under his feet.*

That figure is **him**. The site is his **public-facing interface for
looking at his own work** — and, at the same time, **a tool he
operates himself**, which is what he actually does in real life. Both
readings are load-bearing: it is a window others look through *and* an
instrument he works at. Design for the operator first; the audience is
watching the operator work.

## Working reference: Blade Runner 2049 (not '82)

Villeneuve + Deakins, specifically. The 1982 original is wet neon
maximalism. **2049 is subtraction** — enormous negative space, fog,
desaturation, one color doing all the emotional work, a tiny sharp
figure held in a vast soft void.

The feeling to hit, in Vedanta's words: **"spiky calm."** A calm,
foggy, near-empty field — and then one razor-precise instrument
reading, one blood-red tick, hard hairline edges. **Sparse but
complex**: sparse because it's confident, complex only when you lean
in. The tension between the soft atmosphere and the sharp instrument
*is* the aesthetic. Never busy. Never loud. Precise.

## Reference concept: Pale Fire / cells interlinked

Nabokov's *Pale Fire* is a poem buried inside obsessive commentary —
the work and the apparatus that reads it are one object. **This whole
ecosystem is Vedanta's Pale Fire.** The projects are the poem; this
site is the commentary that indexes them and the instrument he reads
them with.

The spine is the baseline-test litany from the film:

> *A system of **cells interlinked** within **cells interlinked**
> within one stem.*

Read it as a system metaphor, not a navigation specification: the projects are cells; they
interlink (shared data plane, [NATS event mesh](../AGENTS.md), the
contribution grid); **luv is the one stem** they all root into.
Both attempts to turn the metaphor into a replacement shell were rejected.
No replacement navigation model is selected. Work from the current interface
until reusable component language is established.

## Working color direction: restrained displays

2049's displays are often almost monochrome. That restraint is part of the
direction, but it is not a rule that flattens real data. The current site's
**lavender** remains its identity color; btop's existing theme is the clearest
working reference for useful color.

The shared-component study currently uses only a pure-black ground, white
container geometry, white data, and lavender phosphor data. Live, warning,
danger, nominal, hardware, and project-identity hues are not inferred from a
mood reference. They remain open until a real component requires them.

## Current component palette

| Role | Current value | Notes |
|---|---|---|
| Ground | `#000000` | Pure black; no fog texture or global screen layer. |
| Container geometry | `#ffffff` | Crisp frame, rail, control, and focus strokes. No bloom. |
| Neutral data | translucent white | Core plus white emission; opacity carries hierarchy. |
| Phosphor accent | `#c9a0f0` | Lavender core and emission, including the step-zoom envelope. |

This is a calibration for shared primitives, not a global limit on btop or
another data-rich instrument. Future palette additions require an observed
data distinction; the design brief does not choose them in advance.

## Working typography

- **Instrument register** — `GT Pressura Mono` (the real face; the
  exploration falls back to a mono stack since the licensed font can't
  load in a sandbox). Body, readouts, labels, data. Weight + case +
  tracking + color carry hierarchy, since it's one family.
- **Poetic register** — thin, wide-tracked **uppercase** for the
  monumental moments (the baseline-test hero). Rendered as light-weight
  heavily-tracked mono for now; a thin geometric sans is the eventual
  upgrade for this register only.
- Numerals: `tabular-nums` everywhere digits align (scores, clocks,
  readouts).

## Material + motion grammar

Pulled directly from the film's instruments (the ESPER/VK scan
monitors, the spinner HUD, the replicant-record lookups):

- **Two planes** — containers render as crisp surface geometry. Text, icons,
  values, and other data render as a luminous phosphor layer beneath them.
  Controls may combine a container-plane hit surface with data-plane copy or
  iconography. The [interface design system](./design-system.md) owns this
  contract.

- **Luminous implementation, not a CRT costume** — excitation and decay
  should be driven by the real value or terminal cell that changed. A
  global scanline, fog, vignette, or glow overlay cannot be the main source
  of the effect. The UI should feel as though it is the display, not a web
  page placed behind an imitation-display filter.
- **Fog + depth** remain scene references, not a global screen treatment. The
  component ground is pure black. A dormant `MoonBackground` component samples
  `moon.mp4` into a low-resolution pixel canvas and contains substantial
  mobile-resume recovery logic, but `App` does not currently mount it. Whether
  a later composition keeps, replaces, or removes it is an exploration
  question.
- **Hardware bezels + labeled controls** — verbs as instrument keys
  (`V2 · EV · REC · ◄◄ ►►`), not web buttons.
- **Record cards** — drill-downs read like the film's replicant-record
  lookups: labeled fields, a scanning bloom, mugshot/clip grid.
- **Reticles, corner brackets, segmented readouts** — the sharp detail
  that rewards leaning in.
- **The phosphor wave** — the GitHub-grid heritage, reborn: a wave
  sweeps across and illuminates a **data substrate** with phosphor
  afterglow. It's a **universal masthead component whose data = the
  active project** (found-footy: goal/clip discovery; monitor: system
  load; photos: uploads). A found event deposits a lasting bright cell.
- **Motion = spiky calm.** Interactions snap in short mechanical beats.
  The intended `pop → pop → pop` behavior is still unresolved; both shell
  demos implemented it incorrectly. A future component study should connect
  its final beat to a container frame arriving and its data energizing. The
  sequence must never block input. Ambient motion must justify its runtime
  cost. Respect `prefers-reduced-motion`.

## Non-negotiable constraints (what the redesign must NOT break)

Vedanta is "not bought into anything with the current site except":

1. **It's fast and it works.**
2. **Easy to navigate and operate — desktop AND mobile.**
3. It conveys the aesthetic.

The redesign elevates the surface and the atmosphere. It never trades
away operability or mobile fluency to do it. Sparse is the goal; slow
or fiddly is failure.

## Open exploration questions

- Where should the visual split fall inside composite controls such as
  expand/collapse buttons?
- Can a shared viewport-center projection origin give rear-plane data luminous
  volume without pretending that light direction alone proves physical depth?
- How should container arrival and data excitation synchronize in the eventual
  `pop → pop → pop` sequence?
- How should the reduced Workspace, Found Footy, and btop scope express this
  language? About/resume, Spin Cycle, and Long Exposure are outside the
  [supported frontend scope](./plans/frontend-refoundation.md#supported-scope).
- Which display face creates a useful poetic register without weakening
  the instrument register or increasing font cost unnecessarily?
- How much phosphor persistence reads as physical before it begins to
  reduce contrast or make state changes feel slow?
- Does the material need any global treatment at all once live cells and
  values own their excitation behavior?
- How often should the startup reveal replay? The current hypothesis is
  once per session, never as a blocking splash screen.
- How much visual identity should every project share, and where should
  a project's own data determine its masthead and instrumentation?

## Non-goals

- A generic green terminal, fake command prompt, or simulated typing UI.
- A VHS/CRT camera filter dominated by curvature, RGB separation, noise,
  and blur.
- Decorative animation that delays navigation, input, or fresh data.
- Rendering semantic application UI into a canvas at the expense of
  accessibility, selection, or responsive layout.
- Preserving an existing component or pattern only because it has already
  been implemented.
- Replacing the visual shell or navigation before the component system has
  been proven progressively on the current interface. A visually unchanged
  behavioral shell may land first to enforce layout and input invariants.

## What the reference stills say, as a system

Synthesized from the 2049 frames Vedanta pulled (the Pale Fire
baseline test; Sapper's fogged dead tree; the ESPER/VK scan monitor;
the spinner HUD + detective ID card; the mortuary/replicant record;
the spinner rising through cloud into starlight):

- **Color** — near-black grounds that are never flat; nearly monochrome
  instrument displays with two or three visible color families. Additional
  semantic colors must be rare, local, and data-bearing.
- **Type** — thin tracked caps for the poetic register; tiny mono
  labels on instruments; segmented LCD readouts.
- **Materials** — fast excitation and decay at the actual emitting value;
  physical bezels with labeled keys; record cards with labeled fields;
  reticles; radial diagrams. Scanlines and bloom are optional evidence,
  not default layers.
- **Atmosphere** — fog with real depth; light scatter far below; the
  terminal floating above the well. Lonely, cold, quiet, precise,
  after-hours. "Blood-black nothingness."

## Data contracts — semantic truth vs presentation

A principle for the whole rewrite, not just the visuals: **where rendering
logic lives.** Every surface that reads another service's state sits on a
three-layer seam, and the seam belongs in the *middle*:

1. **Internal mechanism** — the other service's implementation (workflow
   tables, status flags, internal vocabularies). *Never crosses the API.* If
   the frontend reads it, the frontend is welded to how that service happens
   to work today and breaks when it changes.
2. **Semantic phase** — the derived, stable *meaning*. *This is the API
   contract.* Derived inside the owning service; consumed as-is by the
   frontend, which does **zero** truth-derivation.
3. **Presentation** — copy, icons, animation, layout. *Lives in the frontend.*
   Rendering known state, not assuming it. The current UI and this redesign
   render different presentation off the same phase.

The failure modes are symmetric: leak layer 1 and the frontend re-implements
pipeline logic and drifts (see the found-footy heuristic that read
`videos.length` as "searching"); bake in layer 3 and the API is welded to one
UI's wording. Hold the seam at layer 2. It's the same line drawn for live
updates — **the API is truth; the frontend renders** (SSE is a hint, REST is
the truth; the backend derives phase, the frontend derives pixels).

### Worked example — Found Footy event presentation

The public event contract carries:

- **`presentation_state`** — `unidentified`, `confirming`, `searching`,
  `complete`, or `removed`; Found Footy derives it from discovery state and
  player identity;
- **`kind`** and **`presentation.label`** — provider-independent event meaning
  and display copy;
- **`presentation.team_side`** and nullable score context — authoritative
  highlighting inputs without consumer-side team matching or goal counting;
- **`videos[]`** — the orthogonal media axis, each with explicit `share_id`.

The frontend renders `presentation_state` and `videos.length` independently:
`searching`+0 shows active discovery, `complete`+0 shows no clips found,
`complete`+N shows clips, `unidentified` explains the absent searchable player,
and `removed` marks the event overturned. A clip can exist in any applicable
state; clip count never derives state.

The BFF preserves these fields and changes only media transport URLs. It does
not expose Found Footy's raw event `phase`, type/detail provider strings, or
internal fixture processing state. React still owns visual composition, but it
does not recover football meaning from raw data.

## Where this connects

- [`AGENTS.md`](../AGENTS.md) — front door; request paths, the found-footy
  live-data path the wave will eventually read from.
- [`docs/architecture.md`](./architecture.md) — how the frontend is served.
- [`docs/plans/frontend-refoundation.md`](./plans/frontend-refoundation.md) —
  active migration and frontend runtime contract.
- [`docs/todo.md`](./todo.md) — unresolved and deferred project work.
- Cross-project cutover context lives in
  [`~/workspace/vedanta-dhobley/docs/plans/2026-08-15-cutover.md`](../../../vedanta-dhobley/docs/plans/2026-08-15-cutover.md).
