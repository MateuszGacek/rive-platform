# rivé guest website · visual brief for Claude Code

**Proposed — 2026-12-26.** Execution brief for the [visual plan](visual-plan.md). Instructions in English; interface copy and owner reports in Polish.

## How to run this

The owner names one stage. Do that stage, show the evidence, stop. A stage listed here is not permission to start it. Read `AGENTS.md`, [project status](../PROJECT-STATUS.md), the [plan](visual-plan.md), [design system](design-system.md) and [owner review](owner-review.md) first.

You are the art director and the senior Astro engineer. The owner has rejected the current look as generic AI output. A tidier version of the same page is a failed result.

## The idea

Dusk in the forest, and one warm window. The guest should feel the moment of arriving.

- A guest must see at once that they can **stay overnight** or **visit Day SPA without a room**.
- One memorable thing per page. Everything around it stays quiet.
- It must be striking as a still at 390 px before anything moves.

## Fixed

- Seven confirmed palette colors and the rivé name. Color **roles** are open.
- Real booking behavior: dates, guests, quote, checkout, reservation link, Day SPA phone handoff, prices and rules.
- `/published.json` may replace the first offer's title, description and photo (`room`, `forest`, `spa`). Keep `#published`, `#pakiety`, `#wydarzenia` and their tests working.
- Sticky header, skip link, focus return, date dialog, styled selects, scroll lock, stable scrollbar gutter.
- The staff panel looks the same afterwards. Put new tokens under `body.guest`, not in shared `:root`.
- No invented amenities, reviews, numbers or awards. Stock or generated images are labelled as illustrative.

## Avoid

These are the measured reasons the current page reads as generated:

- cream page + high-contrast serif + copper accent (`--copper` is not a brand color)
- tracked uppercase eyebrow above headings; a short decorative rule plus arrow
- two identical image/heading/text blocks side by side
- `saturate(.48) sepia(.17)`, the mirrored photo and the pale radial wash over the hero
- three unrelated left edges on one page (64, 120.5 and 192 px at 1440)
- copy that fits any hotel: "Komfortowy odpoczynek w otoczeniu lasu"
- fade-and-slide-up on every section, hover effects on every card

Do not swap this for another default, such as near-black with one neon accent or a newspaper grid.

## Tools

- `frontend-design` sets the look. Do not combine it with Taste Skill or another look-setting skill.
- Impeccable critiques and audits. Its commands can edit files: use review commands until edits are in scope. Decline its hook and live mode unless the owner opts in.
- Emil Kowalski's `animate` and `review-animations` from stage 2.
- Playwright and axe are already installed. Ask before installing anything else or adding a dependency.

## Stage 1 · Static directions

Work in an isolated local preview. Leave the running site on 4321 and its database alone.

1. Write a one-page design plan per direction: color roles, type, grid, one principle, a phone and a desktop wireframe. Ask: would this plan suit any forest hotel? Rewrite whatever would.
2. Build **A · Światło w lesie**, **B · Cztery ściany** and the **repaired control** from the plan. Same copy and photos. Home and `/noclegi/`. No motion.
3. Hero: use the unfiltered, unmirrored photo. In a test, ivory text over the lit windows was unreadable, so recrop or move the title to the dark trees. Compose the phone crop separately.
4. Type: test Brygada 1918 against one sans display option using "Zatrzymaj się bliżej natury", "Twój pobyt w lesie" and "1 249,00 zł".
5. Capture 390×844 and 1440×900, first screen and full page. Look at every capture, name the weakest part, fix it, capture again. At least two rounds.

**Deliver:** a side-by-side comparison, a recommendation, and what each direction gives up. Stop for the owner's choice.

## Stage 2 · Motion studies

On the chosen direction only. Record each from the same start frame, at normal speed and after five repetitions.

| Study | Build |
| --- | --- |
| Control | Instant navigation |
| Morph | Offer photo grows into the next page's hero through a shared `view-transition-name` |
| K1 | Photo cube in a frame, Noclegi / Day SPA, 480–560 ms, no bounce |
| K2 | Camera inside the cube, walls turn around the guest |
| K3 | Full-page quarter turn between home, Noclegi and Day SPA; Back turns the other way |

**K1 geometry.** Outer wrapper clips and sets perspective. Inner element has `preserve-3d`, with no filter, opacity, mask or overflow on it. Faces sit at half the measured frame width; recalculate on resize.

**K3 rules.**

- Native cross-document view transitions: `@view-transition { navigation: auto; }` on both pages. No `ClientRouter`: it writes to `history.state`, where `privateAccess()` in `forms.ts` keeps the reservation key, and it runs page scripts only once.
- Put `perspective()` inside the keyframe transforms. Turn both faces together around a shared edge and check the seam. Safari needs its own check.
- Only marked links between the three pages turn. Skip the transition in `pageswap` / `pagereveal` for form submissions, `/rezerwacja/`, anchors and everything else.
- Interlude's cube (Codrops, MIT) is a timing reference: pull back, quarter turn, come forward, faces dim as they turn. Its full sequence is about 1.9 s. Aim for 700 ms or less.

**All studies.** Links work without JavaScript and never require turning the cube first. Text and forms stay readable. No automatic rotation, no hijacked scroll, no queued turns. Under `prefers-reduced-motion` the change is instant.

**Deliver:** recordings, a recommendation, and "no motion" as a valid answer. Stop for the owner's choice.

## Stage 3 · Build

1. Static version first: guest tokens, home, Noclegi, Day SPA, Kontakt. Then the chosen motion as a separate, removable change.
2. Hero image in the initial HTML with dimensions and high priority. Phone and desktop sources. Proposed budgets: phone hero ≤ 200 KB, new effect JavaScript ≤ 5 KB.
3. Rewrite generic copy in plain Polish that says what the guest can do. Submit it for owner review.
4. Update tests only where approved behavior or structure changed, and say which.

## Stage 4 · Verify and polish

- 320, 390, 768, 1024 and 1440 px; 200% zoom; keyboard; touch; reduced motion; forced colors; slow images.
- Rendered contrast behind the hero title: 3:1 for large text, 4.5:1 for normal text.
- On synthetic data: dates from home to Noclegi, unavailable dates, quote, test checkout, private link reload, Day SPA result, Back and Forward, long published copy, missing `published.json`.
- `pnpm check`, plus three cold loads before and after: LCP, CLS, image bytes, JavaScript bytes. Lab numbers are not field data.
- Show 3–5 people the page for five seconds. Ask what the place is and what they can do there. Then ask them to find the price of a two-night stay.

**Deliver:** before/after captures, results including failures, what was not tested, and how to remove the effect. Update the design system after owner acceptance. No commit, push or deployment without authorization.

## Decision rule

If the page is only special while moving, go back to the still. If the effect slows down booking, remove the effect.
