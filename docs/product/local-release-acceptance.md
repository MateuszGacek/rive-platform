# Rivé — local release priorities and acceptance pack

**Prepared 2026-12-26.** Engineering acceptance for the first complete local evaluation; not a new business-policy approval, production authorization or instruction to start. Use the existing discovery, ADR, capability map and master brief as the source of truth. All names, prices, dates and identifiers below are synthetic; use agreed production rules where established, never infer real prices from fixtures.

## Delivery order, not a feature ceiling

| Order | Workstream and outcome |
| --- | --- |
| 0 | Reconcile source decisions, choose compatible stable versions, define shared contracts and wireframes; create a coverage inventory for all 15 capability areas. |
| 1 | Reproducible monorepo, PostgreSQL and migrations, synthetic seeds, shared contracts, staff access, audit and role boundaries. |
| 2 | Connected catalog, availability, public booking and reception: one source for capacity and confirmed reservation terms; usable guest and staff paths. |
| 3 | Accommodation and Day SPA operations, arrival/exit, guest history, common folio, purchases, allocation, payments, corrections and reporting. |
| 4 | CMS, independent public publication, access-safe management views, Booking intake/reconciliation and manual channel updates; add remaining feasible operational flows from the capability map (SPA, vouchers/events, POS, staff, housekeeping, finance). |
| 5 | Whole-product review: navigation, responsive behavior, accessibility, security, failure/recovery, end-to-end reconciliation, local startup documentation and coverage evidence. Iterate until the approved local scope is satisfied. |

Orders are dependency guides, not independent demos or artificial hard limits. Workstreams may run in parallel when their contracts and file ownership are settled. The lead must explicitly account for each capability ID: implemented and evidenced, deliberately deferred with reason/dependency, or blocked. Real OTA two-way sync is release two; live payments/fiscal devices, marketing campaigns, newsletter delivery, agent posting, real-data migration and external deployment require separate authorization. A simulated integration must be visibly labelled.

## Canonical synthetic fixture and scenario matrix

Seed a fixed virtual property: a studio pool with one immediately bookable unit, a second distinct capacity pool, two unrelated guest records A/B with unrelated bookings, an authorized receptionist, a marketing persona and an administrator. Add a housekeeping/operations persona if that module is implemented. Use an injectable/frozen clock, Europe/Warsaw property time, PLN amounts in integer minor units, stable opaque fixture IDs, and a deterministic reset limited to the test database. Pick synthetic dates (e.g. 2027-02-10 to 2027-02-12) and distinct external references such as OTA-TEST-001. No real contact details; use reserved example addresses. The fixtures are not new commercial policy.

| ID | Exercise via normal entry point | Required evidence/result |
| --- | --- | --- |
| R01 | Guest browses offer and reserves the last available studio; two concurrent clients request that unit. Use a synthetic 1,000 PLN total. | One hold only, no double inventory allocation; other client gets truthful unavailability. Configured 30% deposit = 300 PLN. Price snapshot remains coherent even if catalog pricing changes. |
| R02 | With a frozen clock, test fast-payment 2h hold, bank-transfer 24h hold, same-day online booking and expiration. Submit duplicate simulated payment callback. | Confirmed after required deposit, expired hold frees inventory exactly once, same-day web offers fast payment only. Duplicate callback does not credit twice. If a late payment arrives after resale, retain it as an exception rather than resurrecting the reservation. Authorized receptionist can confirm a phone reservation without deposit where availability permits. |
| R03 | Direct booking occupies final unit; staff enters overlapping Booking reservation OTA-TEST-001 twice, then receives change/cancellation. | Both commitments remain visible; one external identity; no physical double assignment. Conflict is actionable, change/cancel does not erase the direct booking or reopen its unit. Manual OTA inventory update is explicit and recorded; use synthetic intake. |
| R04 | Staff checks in a two-person party, locates their reservation and adds charges. Synthetic stay 1,000 PLN, massage 80 PLN, POS 40 PLN, deposit 300 PLN. Reallocate shared costs, accept two remaining payments. | Folio 1,120 PLN; 300 PLN paid; 820 PLN outstanding, irrespective of allocation. Two payments totaling 820 PLN bring balance to zero. History distinguishes charges, allocations, payments and corrections; never counts deposit as extra sale. |
| R05 | Book Day SPA with overlapping times; confirm two separate guests arriving/leaving at different times; test 40-person reference threshold and four-hour package with opening hours ending at 21:00. | Planned capacity is distinct from actual occupancy, public availability follows the pool, staff exception is explicit at threshold with confirmed bookings prioritized. Minute charging based on each person's elapsed time; last start 17:00 for the example opening hours, early exit unchanged package fee, overtime uses configured minute tariff. Do not invent actual business pricing. |
| R06 | Correct a closed charge/payment example. Replay a request after simulated loss of response and restart worker. | Original event remains, correction linked with amount/reason/author; no duplicate charge or transfer; totals reconcile. Financial reporting separates sales, deposits, actual payments and corrections, with traceable sources. |
| R07 | Guest A attempts to access Guest B's booking link, Marketing requests guest/staff details over API and receptionist attempts admin-only operations. | Server rejects unauthorized access regardless of UI; marketing sees only authorized content and aggregate data; audit records appropriate events without passwords, tokens, card or unnecessary private data. Validate local password login, session policy and revoked access. |
| R08 | Change synthetic CMS offer/photo, preview then publish locally. Disable API/VPS equivalent. Open public pages and attempt booking on phone. | Independent published content/media/contact remain reachable, booking clearly unavailable, no stale booking confirmation. Reconnect and verify real availability. No external publication. |
| R09 | Activate a staff role and test representative desktop/tablet/phone screens; repeat guest reservation and staff check-in/checkout without instructions. | Information architecture and interaction match wireframes and approved premium reference; navigation remains coherent, no inaccessible key actions, keyboard focus and clear empty/loading/error/success states, no horizontal overflow on representative devices. |
| R10 | Back up seeded isolated PostgreSQL, apply representative migration, restore to a fresh database and compare counts, reservations, references and folio totals. | Reproducible commands, migrations run successfully, no real data, restoration reconciles. Document elapsed time and limitations; production RPO/RTO still require a separately agreed policy. |
| R11 | Inspect shared primitive catalog; temporarily adjust a canonical Button token/variant; view public and staff screens at representative widths. | Both consumers update without screen edits, static public renderer stays lightweight, accessible states unchanged; revert temporary change. No duplicated primitive styles or unexplained hardcoded tokens. |

The examples are minimum high-value evidence, not all tests. Add scenarios for every included capability, especially vouchers (partial redemption), events/group capacity, shifts and housekeeping when implemented. For open commercial/fiscal/privacy rules, use documented configurable test assumptions and isolate the affected operation; do not silently make them live policy. Seek owner input only when there is a material conflict or real blocker.

## Completion evidence

Run the applicable C01–C07 [compliance release tests](compliance-release-gates.md#release-tests) with synthetic data; distinguish local engineering readiness from legal/production approval.

- Run clean install/build/typecheck/lint/tests from documented commands; start public site, panel, API, worker and isolated PostgreSQL. Provide synthetic access instructions, not real secrets.
- Record a capability-by-capability table: ID, status, entry point, evidence, limitations and next dependency. Evidence is based on the exact final code revision/working tree, not legacy screenshots or a prior green build.
- Maintain a small set of repeatable end-to-end fixtures plus targeted transaction, permission and failure tests. Include independent review and fixes; re-run the affected flows and whole-product smoke afterward. Test responsiveness on representative widths and manually inspect actual screens, not an exhaustive screenshot farm.
- Document startup, failure recovery, deployment separation, security findings, external integration constraints, and what is unresolved. Leave the local application runnable for owner evaluation. Do not claim production/legal readiness without separate validated gates.
- Final delivery is the whole coherent authorized local release, not completion of one module. The lead chooses the next useful step until criteria are met or a real blocker prevents independent work.

## Explicit stop boundaries

No production deployment, paid external calls/services, messaging, customer/employee records, actual accounts, real OTA credentials, real payments, irreversible data operations, or GitHub push without owner authorization. No broader personal-device permissions or safety setting changes. Preserve existing local edits; generated artifacts stay out of version control; report any unresolved risks even if the build runs.
