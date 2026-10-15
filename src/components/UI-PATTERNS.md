# UI Patterns & Solutions

Status: current-production behavior and migration evidence. The
[frontend re-foundation plan](../../docs/plans/frontend-refoundation.md) and
[interface design system](../../docs/design-system.md) govern new shared
components. Preserve the verified behavior here, but do not promote every
implementation detail into the new API.

This document describes established patterns in the current codebase,
including hard-won solutions to cross-platform interaction issues.

---

## 🔘 Interactive Buttons (CSS-Only Pattern)

### The Problem
We spent **weeks** trying to get consistent hover/active states on buttons across desktop and mobile. React state-based solutions (`useState` for hover/pressed`) caused:
- Touch events not releasing properly on iOS
- Flickering states
- Inconsistent behavior between browsers
- Complex event handler logic that was hard to maintain

### The Solution: Pure CSS with `.nav-btn` and `.text-btn`

**Location:** Global styles defined in `/src/components/header.tsx` (BottomNav component)

**Key insight:** CSS `:hover` and `:active` pseudo-classes work reliably across all platforms when used correctly:
- Use `@media (hover: hover)` to apply hover styles **only on devices that support hover** (desktop)
- Use `:active` for the pressed state - works on both touch and mouse
- **Critical for iOS:** Add `onTouchStart={() => {}}` to elements to enable `:active` states

### Two Button Classes

#### `.nav-btn` - Icon buttons with line/fill swap
Swaps between outline (line) and filled icons on interaction:

```tsx
<button className="nav-btn p-1" onTouchStart={() => {}}>
  <RiHomeLine className="icon-line w-5 h-5" />
  <RiHomeFill className="icon-fill w-5 h-5" />
</button>
```

**How it works:**
- Default: `.icon-line` visible, `.icon-fill` hidden
- Hover (desktop only): `.icon-line` hidden, `.icon-fill` visible
- Active (touch & click): `.icon-line` hidden, `.icon-fill` visible + lavender color

#### `.text-btn` - Text-only buttons
Color change only, no icon swap:

```tsx
<button className="text-btn px-2 py-1" onTouchStart={() => {}}>
  Click me
</button>
```

**How it works:**
- Default: `text-corpo-text`
- Hover (desktop only): `text-corpo-light`
- Active (touch & click): `text-lavender`

### Immediate control feedback

Hover, press, release, focus, and state changes snap to their existing styles:
no color fade, easing, or sliding switch thumb. The shared classes in
[header.tsx](./header.tsx) explicitly set `transition: none`; shared Button,
BreadcrumbLink, Badge, and Switch primitives use `transition-none`, including
the switch thumb. Project-local controls follow the same rule. Do not restore
the inherited shadcn `transition-colors` default or add a per-page timeout.

On 2026-09-13, browser inspection found a 150 ms breadcrumb color transition
on dev and production while the adjacent up-arrow snapped immediately. The
source correction removes that inconsistency without changing state colors,
line/fill swaps, click handlers, or the existing touch workaround.

This is a control-feedback policy, not a global animation ban. GitHub's
contribution display, loading/live-status signals, and isolated phosphor
experiments remain independent; never disable every descendant's animation
to make a button snap. See the [interaction contract](../../docs/interaction-principles.md#5-respond-immediately-make-effects-optional)
and [browser regression](../../tests/control-feedback/README.md).

### Critical: iOS `:active` Workaround

iOS Safari doesn't trigger `:active` states on tap unless the element has a touch event listener. Add an empty handler:

```tsx
onTouchStart={() => {}} // Required for iOS :active to work
```

This is a compatibility workaround in the current buttons. Centralize it in a
shared action primitive and retest it against the supported iOS versions rather
than copying empty handlers throughout new project components.

### When NOT to Use `.nav-btn`

If you only have a single icon (no line/fill pair), don't use `.nav-btn`. Use a simpler approach:

```tsx
<button 
  className="text-btn p-1"
  onTouchStart={() => {}}
>
  <RiSomeIcon className="w-5 h-5" />
</button>
```

---

## Found Footy fixture headers

**Deployed correction (2026-10-10), frontend `dd2775b`:** a competition containing any
displayed fixture with backend-owned `round_kind: final` stays locked open,
even when a third-place match is in the same group. The section header is not
a toggle; individual fixture/event expansion is unchanged. This replaces the
old requirement that every displayed fixture be a final. Accordion policy
belongs here; football classification remains in Found Footy.

The header keeps two independent rows in grouped and search views:

- Team names/score on the first row, with discovery/search indicators and the
  backend-selected match clock or status at the right.
- Competition/round on the second row, with scheduled kickoff at the right.

Kickoff remains visible for upcoming, playing, finished, and deferred fixtures,
including rows without a round label. Only upcoming fixtures append a countdown;
it is removed when the backend changes the presentation state. Kickoff uses the
API's fixture date and the existing Local/UTC formatter, not a locally inferred
actual start time. A schedule change returned by the API updates the label.

For upcoming fixtures the countdown sits to the left of kickoff, for example
`11m · 21:30 EDT`. Kickoff is the stable right-hand anchor before and after the
countdown disappears; countdown width grows left and cannot shift kickoff.
This anchor order is deployed in production; see the
[release record](../../deploy/INFRA-NOTES.md#7-kickoff-anchor-rollout--2026-09-18).

The countdown continues past zero instead of saying `Starting...`:
`2m → 1m → 0m → −1m → −2m`. Negative values mean whole minutes past scheduled
kickoff while the backend still says upcoming; they do not assert a confirmed
delay or match progress. Sub-minute distances show `0m`, never `−0m`. Hours
keep the existing compact format, including `−1h 5m` when overdue. Only a
backend presentation change removes the countdown, not the local wall clock.

The second row must not reserve width beside team names on the first row.
One local `FixtureMetadata` component owns the schedule row in all fixture
variants. Clock/status selection, ordering, expansion, and stream contracts
are unchanged. See [browser acceptance](../../tests/fixture-schedule/README.md).
Both kickoff retention and the signed countdown are deployed in production;
see the [release record](../../deploy/INFRA-NOTES.md#6-fixture-schedule-rollout--2026-09-16).

---

## 🎬 Video Player Controls

The [Found Footy media contract](../../docs/found-footy-media.md) owns playback,
input modality, native-control ownership, recovery, retained shares, and
[URL entry/dismissal](../../docs/found-footy-media.md#delivery-and-entry-paths).
The implementation is `VideoModal` in
[the browser component](./found-footy-browser.tsx).

Do not copy a simplified player example into another route: buffered startup,
native seeking, user gestures, and stale play promises are one contract. The
[shared dialog primitive](../../docs/plans/frontend-refoundation.md#3-establish-behavior-primitives)
is still planned; the current modal is not that reusable API. Physical-device
acceptance remains in the [active TODO](../../docs/todo.md).

---

## Mobile viewport and scrolling

The document is the current production portal's sole vertical scroll owner.
Do not recreate a page-sized fixed overflow container inside a project route.
The target shell profiles and contained desktop/standalone experiment are
defined in the [frontend shell plan](../../docs/plans/frontend-shell.md).
Mobile WebKit relates its dynamic browser bars, visual viewport, keyboard,
history restoration, and native scroll anchoring to document scroll.

- Keep `viewport-fit=cover`, then apply every relevant
  `env(safe-area-inset-*)` value at the shell boundary.
- Size the fixed bottom navigation from its base height plus the bottom safe
  area. Give document content the same terminal padding.
- Use a `standalone` web app manifest for the installed experience. A normal
  browser tab cannot force browser chrome to stay hidden.
- Preserve browser zoom and text selection.
- A disclosure collapse must not clamp or jump the current viewport. Capture
  the document height and scroll position before that interaction, retain the
  exact removed height as temporary space before paint, and consume that space
  only after the user has scrolled it completely outside the viewport. Never
  trim it continuously: doing so pins the user to a moving document maximum and
  breaks reverse scrolling. Expansion may consume retained space. Never retain
  a route-lifetime high-water height or let temporary space grow in response to
  unrelated renders.
- Treat stable controls above variable content as an anchor boundary. Found
  Footy's advisory and date controls do not move when the fixture region below
  expands, collapses, or changes date.
- Let the browser own keyboard viewport changes. Do not restore `scrollTop` on
  a timer while an iOS keyboard is closing.

Physical iPhone Safari, Chrome, and installed-home-screen verification is the
acceptance gate for changes to this contract.

---

## 📝 General Principles

1. **Prefer CSS over JavaScript for interaction states** - More reliable, less code, better performance
2. **Use `@media (hover: hover)`** - Don't apply hover styles on touch devices
3. **Centralize the current iOS `:active` workaround** - Keep it where current
   testing requires it; do not scatter new empty handlers across project code
4. **Treat autoplay as optional** - Prove playback started and provide a direct user-action fallback
5. **Grace periods prevent event bleed-through** - Especially important for modals/overlays
6. **Branch on input capability, not viewport width or user agent** - Prefer
   CSS interaction media queries and `PointerEvent.pointerType`; hybrid devices
   can use mouse and touch in one session
