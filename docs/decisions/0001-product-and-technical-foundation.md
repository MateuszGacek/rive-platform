# ADR-0001: Product and technical foundation

- Status: Accepted (direction and named components)
- Date: 2026-12-26
- Owner: Mateusz Gacek
- Scope: local planning; no infrastructure purchase, installed dependencies or production implementation authorized by this record.

## Context

Rivé combines a hospitality and wellness website, staff operations, bookings, payments, reporting and future marketing automation. One property and a small team favor a shared transactional core. The public website must remain informative even when operational infrastructure is unavailable. The owner rejected a more expensive managed PaaS estimate.

## Options and trade-offs

- A single Next.js application simplifies deployment, but couples the operational and public runtimes. Separate public and staff clients with a modular API cost more contract testing while preserving independent web delivery. Rails is a plausible alternative but fits the team's TypeScript skills less directly.
- A managed app/database/worker platform reduces administration but was too expensive. A budget EU VPS plus independent static hosting trades resilience of the operational process for lower recurring cost and requires backups and an operator.
- Prisma is a candidate for typed access but advanced PostgreSQL constraints can require custom SQL migrations. Drizzle also supports transactions and custom SQL; its closer-to-SQL model fits booking invariants. A PostgreSQL queue avoids a second Redis service when load is small.

## Decision

- Astro public web (static published content and public images independent of API); React/TypeScript staff panel; NestJS modular API; PostgreSQL; one pnpm monorepo. REST and OpenAPI contracts shared by clients. Drizzle and versioned migrations, Better Auth for staff accounts/sessions with 2FA, pg-boss for background jobs. No immediate microservices, Redis or separate commercial CMS/CRM.
- VPS for operational core with isolated PostgreSQL and encrypted off-server backup; public site independently hosted. Proposed price comparison and vendors in [architecture notes](../product/mvp-architecture.md#rewalidacja-założeń--2026-12-26), not a purchase or verified capacity.
- CMS, CRM and staff roles in Rivé; future Google marketing, newsletter and separately scoped agents. Booking.com import/manual updates first, automatic bidirectional sync in release two, subject to access.
- Adopt stable mutually compatible versions after verifying dependencies; exact versions, deployment providers and recovery parameters remain to be decided. No custom cryptographic authentication design.

## Consequences and risks

- A public site can show last published descriptive content and contact while dynamic reservations fail closed with an unavailable message. Media must not depend on the operational VPS. A single VPS cannot guarantee ongoing operational availability; a documented reception procedure and tested recovery are required.
- Booking integrity must be enforced by transactional writes and database constraints, including concrete unit overlap, capacity exceptions, retries and OTA conflicts. Do not equate ORM types with integrity guarantees. Use SQL migrations where necessary and test them on a real PostgreSQL instance.
- Better Auth handles identity; domain-specific server authorization remains our responsibility. Verify mandatory 2FA, disable/invalidate sessions, cross-origin/CSRF controls, guest token scope, revocation and role/resource-level checks. NestJS Fastify integration for Better Auth is still beta in its current docs; do not assume production compatibility. Prefer supported adapter after checking.
- pg-boss can enqueue inside a PostgreSQL transaction; external side effects require idempotency, retries, reconciliation and monitoring. Test worker restart and booking hold expiry.
- Security, privacy, lawful data processing and audit apply across release phases. Store no raw card data; production rollout requires separate owner acceptance and compliance review.

## Follow-up

[Product architecture](../product/mvp-architecture.md), [capability map](../product/capability-map.md), [roadmap](../PROJECT-ROADMAP.md), [decision queue](../product/open-questions.md). Relevant vendor docs rechecked 2026-12-26: [Drizzle transactions](https://orm.drizzle.team/docs/transactions), [custom migrations](https://orm.drizzle.team/docs/drizzle-kit-generate), [Better Auth NestJS](https://better-auth.com/docs/integrations/nestjs), [2FA](https://better-auth.com/docs/plugins/2fa), [pg-boss](https://github.com/timgit/pg-boss), [NestJS OpenAPI](https://docs.nestjs.com/openapi/introduction). Technical suitability supported by documentation; no benchmark, POC or production verification yet.
