# Rivé — living release checklist (GO / NO-GO)

**Status: LOCAL ENGINEERING PASS · OWNER EVALUATION PENDING · PRODUCTION NO-GO.** Owner requested a single source of truth for release readiness. Update this document continuously during implementation and at each candidate release. Every unchecked item is pending, not implicitly passed. Link evidence for the exact release candidate, record reviewer/owner, date and result. Mark not applicable only with a reason; deferred features must be disabled and not advertised as live. Use the linked detailed specifications rather than duplicating legal or business rules.

## Local product evaluation
- [x] L01 All 15 capability areas mapped to implemented, deferred or blocked with evidence; no unmarked placeholder or fake working operation.
- [x] L02 Wireframe and responsive navigation review; approved premium design, shared component catalog and canonical tokens; no inconsistent screen-level primitives.
- [x] L03 Reproducible clean install, migrations, seeds, typechecks/builds/tests and actual local guest + staff flows; independent review and fixes. See [R01–R11 acceptance pack](local-release-acceptance.md).
- [x] L04 Reservation concurrency, hold expiry/late payment, OTA conflict and deduplication, Day SPA occupancy, shared folio, corrections, and report reconciliation verified.
- [x] L05 Local security/privacy/failure/recovery tests with synthetic data; capability coverage and remaining limitations explained, owner can start and evaluate the application.
- [x] L06 Compliance structure and test cases implemented for in-scope features; sample wording explicitly marked, no real data, messages or transactions.

## Production launch gates — do not publish or turn on live features until accepted
- [ ] P01 Owner approves actual scope, deployment, domain/provider choices, budget and live functionality; no accidental enablement of deferred integrations.
- [ ] P02 RODO: approved data inventory and purposes, lawful bases, retention and rights process, controller details, processor/transfer assessment and approved versioned privacy notice. Verify collection minimization and rights workflows.
- [ ] P03 Cookies: live scripts/storage/third parties inventoried; necessary vs optional assessed; informed granular choice and withdrawal tested, nonessential requests blocked before consent; booking works after rejection. If no optional trackers, document that.
- [ ] P04 Newsletter/marketing: separate voluntary opt-in, consent evidence, unsubscribe and queue suppression validated; no mandatory marketing consent; approved vendors and actual messaging copy, feature remains off until authorized.
- [ ] P05 Store and accommodation: approved electronic-services/purchase/booking/voucher terms, correct legal entity and contacts; product-specific cancellations, withdrawal, complaints and refunds verified; durable order confirmation, paid-order action, correct total/fees and policy version. No unapproved template published.
- [ ] P06 Payments: chosen provider and sandbox-to-live boundary reviewed; reconciliation, duplicate/late/failure/refund paths, access, no card data stored; accountant approves actual VAT, receipts, KSeF applicability and fiscal process.
- [ ] P07 Accessibility and price/review disclosures: applicable laws assessed, complete purchase/consent path tested with accessible interface, price history and truthful advertising/availability verified; approved content accessible.
- [ ] P08 Security: independent review of authentication/MFA, permissions and direct API misuse, secret/config handling, dependencies/licenses, patching, TLS, logging/monitoring, incident response, and no real data in public repository. Open severe risks block release.
- [ ] P09 Recovery and operations: verified offsite encrypted backup and restore, explicit recovery targets, rollback rehearsal, operator runbook, staff onboarding; public content remains accessible during API outage, purchase disabled on uncertain availability.
- [ ] P10 Booking/integrations: actual lawful intake and operational/manual updates verified; bidirectional automated sync remains release two unless separately agreed. Test failure/reconciliation, confirm access and no false sync status.
- [ ] P11 Final legal/privacy and accountant sign-off for applicable live scope, using [compliance research and C01–C07](compliance-release-gates.md). Any unresolved issue blocks the affected live flow.
- [ ] P12 Production-candidate end-to-end smoke on authorized staging, correct domain/config/SEO, accessibility, image/content rights, device checks, explicit final GO from owner; no deployment before approval.

## Evidence per candidate

2026-12-26 · [Owner feedback iteration](../design/owner-review.md) · `d0af4989e3110917eb03ed90358d146cf3eca49fe5c6732c59d2556c53aef376`. L02 and L03 rechecked by integration lead with the new controls and 40 tests. L04–L06 regression suite rerun. [Results and limits](local-release-report.md). The table below records the original local candidate and outstanding launch gates.

2026-12-26 · [Local working tree](local-release-report.md) · `099dc77f85cfebfae098ddd67479cdcdf3f1d852fa1c2f33e8bd2a43029b99fb`. Review roles for P01–P12 indicate who needs to verify those gates. No production sign-off was requested or recorded.

| ID | Status (pending/pass/blocked/not applicable) | Evidence (test, artifact, revision) | Reviewer/owner | Date / next action |
| --- | --- | --- | --- | --- |
| L01 | Pass locally | [Coverage](local-release-report.md) · 68 IDs across 15 areas, 29 working, 27 partial and 12 deferred | Integration lead | 2026-12-26 · owner evaluation pending |
| L02 | Pass locally | [WWW](../design/web-wireframes.md), [panel](../design/panel-wireframes.md), [shared primitives](../design/design-system.md#implementacja-lokalna--2026-12-26). R11 checked 27 computed states and identical restored CSS | Integration, web and panel reviewers | 2026-12-26 · physical devices pending |
| L03 | Pass locally | [Start](../../README.md#uruchomienie) and [candidate report](local-release-report.md) · clean offline install, fresh PostgreSQL, 8 app migrations, 37 passing tests and smoke via ordinary ports | Integration lead and three scoped reviewers | 2026-12-26 |
| L04 | Pass locally | [Business invariants](../../apps/api/src/core/core.test.ts) and [browser](../../tests/panel-workflows.spec.ts) · R01–R06 with shared SPA/stay charge, sale retry, OTA conflict and price changes | Core and panel reviewers, integration lead | 2026-12-26 |
| L05 | Pass locally | [HTTP permissions](../../apps/api/src/http.test.ts), [outage](../../tests/acceptance.spec.ts), [restore](../../scripts/recovery.mjs) and [procedures](local-operations.md) · R07–R10 | Core reviewer and integration lead | 2026-12-26 |
| L06 | Pass locally | [C01–C07 and limitations](local-release-report.md#zgodność-lokalna-oraz-niezależny-przegląd). Synthetic checkout and receipt, rights review, opt-out, static archived terms and print fix | Web and panel reviewers, integration lead | 2026-12-26 · specialist sign-off pending |
| P01 | Blocked | [Authorization](../PROJECT-STATUS.md) covers local execution only | Owner | 2026-12-26 · approve scope, hosting and costs |
| P02 | Blocked | [Field inventory](local-operations.md), simulated review only | Owner and privacy specialist | 2026-12-26 · approve bases, controller, processors, rights and retention |
| P03 | Pending | C01 no optional tools, only local origins | Privacy reviewer | 2026-12-26 · retest deployed inventory before launch |
| P04 | Blocked | C02 local suppression, delivery disabled | Owner and legal reviewer | 2026-12-26 · approve provider and wording |
| P05 | Blocked | C03 sample local-v1, no live store | Owner and legal reviewer | 2026-12-26 · approve actual terms and confirmation |
| P06 | Blocked | C06 SIM documents and test payments only | Accountant and payments lead | 2026-12-26 · determine fiscal flow and provider |
| P07 | Pending | C05–C06 sample data, Chrome and axe only | Accessibility and legal reviewers | 2026-12-26 · device, assistive tech and disclosure review |
| P08 | Pending | R07, C07, dependency review and local-only credentials | Independent security reviewer | 2026-12-26 · audit real hosting, secrets, TLS and operational access |
| P09 | Blocked | R08 and R10 same-machine drill | Operator and owner | 2026-12-26 · agree targets, encrypted offsite restore and training |
| P10 | Blocked | R03 synthetic import only | Channel operator | 2026-12-26 · verify lawful intake, access and reconciliation |
| P11 | Blocked | [Compliance gates](compliance-release-gates.md) remain open | Legal, privacy and accounting reviewers | 2026-12-26 · obtain actual sign-offs |
| P12 | Blocked | No approved external candidate or staging | Owner | 2026-12-26 · verify final environment, content rights and authorize launch |

The local review may pass while production gates remain pending. A GO for local development is not approval for production, external communication or real data.
