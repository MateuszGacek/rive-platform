import { randomBytes, randomUUID, createHash } from 'node:crypto'
import type { CoreInputs } from '@rive/shared/core'
import type { PoolClient } from 'pg'
import type { ExtraInputs, ExtraOutputs, Staff } from '@rive/shared'
import { coreActions } from './core/index.js'
import { requireThat, rooms, type Context } from './core/common.js'
import { latest, eventPages } from './publication.js'
import { guestView } from '@rive/shared/core'

export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const newToken = () => randomBytes(32).toString('base64url')
type Extra = Exclude<keyof ExtraInputs, 'login' | 'logout' | 'verify'>
type Work = Context & { user?: Staff }
type Handlers = {
  [K in Extra]: (client: PoolClient, input: ExtraInputs[K], ctx: Work) => Promise<ExtraOutputs[K]>
}
const ok = { ok: true } as const
const changed = (count: number | null) =>
  requireThat(count, 'CONFLICT', 'Stan uległ zmianie. Odśwież widok i spróbuj ponownie.')
async function verify(c: PoolClient, input: ExtraInputs['guestBooking'], ctx: Context) {
  const link = await c.query(
    'select 1 from guest_links where booking_id=$1 and digest=$2 and not revoked and expires_at>$3 for share',
    [input.id, digest(input.token), ctx.now],
  )
  requireThat(link.rowCount, 'LINK', 'Link jest nieprawidłowy lub wygasł.', 403)
}
export async function changeDates(c: PoolClient, input: CoreInputs['reschedule'], ctx: Context) {
  await c.query('select 1 from guest_links where booking_id=$1 for update', [input.id])
  const result = await coreActions.reschedule(c, input, ctx)
  await c.query(
    "update guest_links set expires_at=($2::date + 1)::timestamp at time zone 'Europe/Warsaw' where booking_id=$1",
    [input.id, result.to],
  )
  return result
}
export const operations: Handlers = {
  clock: async (_c, _input, { now }) => ({
    today: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(now),
    now: now.toISOString(),
  }),
  me: async (_c, _input, ctx) => ctx.user!,
  guestReserve: async (c, input, ctx) => {
    const booking = await coreActions.reserve(c, input, ctx)
    const token = newToken()
    await c.query(
      "insert into guest_links(booking_id,digest,expires_at) values($1,$2,($3::date + 1)::timestamp at time zone 'Europe/Warsaw')",
      [booking.id, digest(token), booking.to],
    )
    return { booking: guestView(booking), token }
  },
  guestBooking: async (c, input, ctx) => {
    await verify(c, input, ctx)
    const snapshot = await c.query(
      'select from_date::text as "from",to_date::text as "to",pool,guests,total,deposit,terms from booking_terms where booking_id=$1 order by id limit 1',
      [input.id],
    )
    return { ...guestView(await coreActions.booking(c, { id: input.id }, ctx)), original: snapshot.rows[0] }
  },
  guestPayment: async (c, input, ctx) => {
    await verify(c, input, ctx)
    const booking = await coreActions.booking(c, { id: input.id }, ctx)
    requireThat(
      booking.method === 'fast' && ['hold', 'confirmed'].includes(booking.status),
      'PAYMENT',
      'Sprawdź termin i metodę wpłaty.',
    )
    return guestView(
      await coreActions.payment(
        c,
        { id: input.id, amount: booking.deposit, method: 'fast', reference: 'local-' + input.id },
        ctx,
      ),
    )
  },
  guestReprice: async (c, input, ctx) => {
    await verify(c, input, ctx)
    return coreActions.reprice(c, { id: input.id, from: input.from, to: input.to }, ctx)
  },
  guestCancel: async (c, input, ctx) => {
    await verify(c, input, ctx)
    return guestView(await coreActions.cancel(c, { id: input.id }, ctx))
  },
  guestReschedule: async (c, input, ctx) => {
    const valid = await c.query(
      'select 1 from guest_links where booking_id=$1 and digest=$2 and not revoked and expires_at>$3 for update',
      [input.id, digest(input.token), ctx.now],
    )
    requireThat(valid.rowCount, 'LINK', 'Sprawdź link do rezerwacji.', 403)
    const result = await changeDates(
      c,
      { id: input.id, from: input.from, to: input.to, total: input.total },
      ctx,
    )
    return guestView(result)
  },
  revokeLink: async (c, { id }) => {
    changed((await c.query('update guest_links set revoked=true where booking_id=$1', [id])).rowCount)
    return ok
  },
  contact: async (c, { email, message }) => {
    await c.query('insert into messages(email,message) values ($1,$2)', [email, message])
    return ok
  },
  inbox: async (c) =>
    (await c.query('select email,message,at from messages order by at desc limit 100')).rows,
  subscribe: async (c, { email }, ctx) => {
    await c.query('select pg_advisory_xact_lock(hashtextextended($1, 1))', [email.toLowerCase()])
    const token = newToken()
    await c.query("insert into consents values ($1,$2,'local-v1','web-email-newsletter',$3,null)", [
      digest(token),
      email.toLowerCase(),
      ctx.now,
    ])
    await c.query("insert into campaign_queue values($1,'simulated')", [digest(token)])
    return { token }
  },
  unsubscribe: async (c, { token }, ctx) => {
    await c.query('select pg_advisory_xact_lock(hashtextextended(email, 1)) from consents where digest=$1', [
      digest(token),
    ])
    await c.query(
      'update consents set withdrawn_at=coalesce(withdrawn_at,$2) where email=(select email from consents where digest=$1)',
      [digest(token), ctx.now],
    )
    await c.query(
      "update campaign_queue set status='suppressed' where consent in(select digest from consents where withdrawn_at is not null)",
    )
    return ok
  },
  privacyRequest: async (c, { email, kind }) => {
    await c.query('insert into rights_requests(email,kind) values ($1,$2)', [email, kind])
    return ok
  },
  privacyCases: async (c) =>
    (
      await c.query(`select id,email,kind,status,
 (select count(*)::int from messages m where lower(m.email)=lower(r.email)) as "messageCount",
 (select count(*)::int from bookings b where lower(b.email)=lower(r.email)) as "protectedCount"
 from rights_requests r order by created_at desc`)
    ).rows,
  resolveCase: async (c, { id }, ctx) => {
    changed(
      (
        await c.query(
          "update rights_requests set status='reviewed',reviewed_by=$2 where id=$1 and status='pending'",
          [id, ctx.actor],
        )
      ).rowCount,
    )
    return ok
  },
  marketingSummary: async (c) =>
    (
      await c.query(`select
 (select count(*)::int from bookings where source='web' and status in ('confirmed','checked_in')) as confirmed,
 (select count(*)::int from messages) as inquiries`)
    ).rows[0],
  eventPages: async (c, _, ctx) => ({ events: await eventPages(c, ctx.now) }),
  publishEvent: async (c, input, ctx) => {
    const event = await c.query('select 1 from events where id=$1 and starts_at>$2 for update', [
      input.id,
      ctx.now,
    ])
    requireThat(event.rowCount, 'EVENT', 'Sprawdź termin wydarzenia.')
    const prior = await c.query('select max(version) as current from event_pages where event_id=$1', [
      input.id,
    ])
    requireThat(
      (prior.rows[0].current ?? 0) === input.version,
      'VERSION',
      'Treść uległa zmianie. Wczytaj aktualną wersję.',
    )
    await c.query(
      'insert into event_pages(event_id,version,description,published,author) values ($1,$2,$3,$4,$5)',
      [input.id, input.version + 1, input.description, input.published, ctx.actor],
    )
    return { events: await eventPages(c, ctx.now) }
  },
  cms: latest,
  publish: async (c, input, ctx) => {
    await c.query('select pg_advisory_xact_lock(83490)')
    requireThat(
      (await latest(c)).version === input.version,
      'VERSION',
      'Opublikowano już nowszą wersję. Wczytaj ją ponownie.',
    )
    await c.query(
      'insert into publications(version,title,description,photo,author) values ($1,$2,$3,$4,$5)',
      [input.version + 1, input.title, input.description, input.photo, ctx.actor],
    )
    return latest(c)
  },
  rooms: rooms,
  staff: async (c) =>
    (await c.query('select s.*,u.name,u.email from staff s join "user" u on s.id=u.id order by role')).rows,
  setAccess: async (c, { id, active }, ctx) => {
    requireThat(id !== ctx.actor, 'SELF', 'Nie można zmienić własnego dostępu.')
    changed((await c.query('update staff set active=$2 where id=$1', [id, active])).rowCount)
    await c.query('delete from session where "userId"=$1', [id])
    return ok
  },
  audit: async (c) =>
    (await c.query('select actor,action,result,at from audit_log order by seq desc limit 100')).rows,
  shifts: async (c, _, ctx) =>
    (
      await c.query(
        'select id,started as start,ended as "end" from shifts where employee=$1 order by started desc',
        [ctx.actor],
      )
    ).rows,
  startShift: async (c, _, ctx) => {
    await c.query('insert into shifts(employee,started) values ($1,$2)', [ctx.actor, ctx.now])
    return ok
  },
  endShift: async (c, _, ctx) => {
    changed(
      (await c.query('update shifts set ended=$2 where employee=$1 and ended is null', [ctx.actor, ctx.now]))
        .rowCount,
    )
    return ok
  },
  saveShift: async (c, { id, start, end }, ctx) => {
    requireThat(
      new Date(end) > new Date(start) && new Date(end) <= ctx.now,
      'TIME',
      'Sprawdź godziny wykonanej pracy.',
    )
    if (id) {
      const prior = await c.query('select * from shifts where employee=$1 and id=$2 for update', [
        ctx.actor,
        id,
      ])
      changed(prior.rowCount)
      await c.query(
        'insert into shift_history(shift_id,started,ended,actor) select id,started,ended,employee from shifts where id=$1',
        [id],
      )
      await c.query('update shifts set started=$2,ended=$3 where id=$1', [id, start, end])
    } else
      await c.query('insert into shifts(employee,started,ended) values ($1,$2,$3)', [ctx.actor, start, end])
    return ok
  },
  services: async (c) => ({
    vouchers: (await c.query('select code,amount,remaining from vouchers order by created_at desc')).rows,
    events: (
      await c.query(
        'select e.id,name,e.starts_at as "startsAt",l.ends_at as "endsAt",l.places as "spaPlaces",capacity,price,sold from events e left join spa_limits l on e.id=l.id order by e.starts_at',
      )
    ).rows,
  }),
  issueVoucher: async (c, { amount }, ctx) => {
    const code = randomBytes(8).toString('hex').toUpperCase()
    await c.query('insert into vouchers(code,amount,remaining,issuer) values($1,$2,$2,$3)', [
      code,
      amount,
      ctx.actor,
    ])
    return { code, amount, remaining: amount }
  },
  redeemVoucher: async (c, { code, id, amount }, ctx) => {
    const result = await c.query(
      'update vouchers set remaining=remaining-$2 where code=$1 and remaining>=$2',
      [code, amount],
    )
    requireThat(result.rowCount, 'VOUCHER', 'Sprawdź kod i dostępne środki.')
    const reference = randomUUID()
    await coreActions.payment(c, { id, amount, method: 'voucher', reference }, ctx)
    await c.query('insert into service_sales(reference,voucher,quantity) values($1,$2,1)', [
      'payment:' + reference,
      code,
    ])
    return ok
  },
  createEvent: async (c, { name, startsAt, price, capacity, endsAt, spaPlaces }, ctx) => {
    requireThat(new Date(startsAt) > ctx.now, 'DATE', 'Wybierz przyszły termin.')
    requireThat(
      (!endsAt && !spaPlaces) || (endsAt && spaPlaces && new Date(endsAt) > new Date(startsAt)),
      'SPA',
      'Sprawdź czas i liczbę miejsc SPA.',
    )
    await c.query('select pg_advisory_xact_lock(58693,1)')
    const event = await c.query(
      'insert into events(name,starts_at,price,capacity) values ($1,$2,$3,$4) returning id',
      [name, startsAt, price, capacity],
    )
    if (spaPlaces)
      await c.query('insert into spa_limits(id,starts_at,ends_at,places) values ($1,$2,$3,$4)', [
        event.rows[0].id,
        startsAt,
        endsAt,
        spaPlaces,
      ])
    return ok
  },
  sellTickets: async (c, { eventId, id, guests }, ctx) => {
    const result = await c.query(
      'update events set sold=sold+$2 where id=$1 and capacity>=sold+$2 and starts_at>$3 returning name,price',
      [eventId, guests, ctx.now],
    )
    requireThat(result.rowCount, 'TICKETS', 'Brak wymaganej liczby miejsc lub wydarzenie już się rozpoczęło.')
    const reference = randomUUID()
    const event = result.rows[0]
    requireThat(event.price * guests <= 100000000, 'AMOUNT', 'Zbyt duża kwota transakcji.')
    await coreActions.charge(
      c,
      { id, label: event.name + ' × ' + guests, category: 'event', amount: event.price * guests, reference },
      ctx,
    )
    await c.query('insert into service_sales(reference,event_id,quantity) values($1,$2,$3)', [
      'sale:' + reference,
      eventId,
      guests,
    ])
    return ok
  },
  receipt: async (c, { id, kind }, ctx) => {
    await c.query('select 1 from bookings where id=$1 for update', [id])
    const b = await coreActions.booking(c, { id }, ctx)
    requireThat(b.closed && b.balance === 0, 'FOLIO', 'Najpierw rozlicz i zamknij rachunek.')
    const row = await c.query(
      'insert into simulated_receipts(number,booking_id,kind,total) values ($1,$2,$3,$4) on conflict (booking_id) do nothing returning number,kind,total',
      ['SIM-' + randomUUID(), id, kind, b.sales],
    )
    const receipt =
      row.rows[0] ??
      (await c.query('select number,kind,total from simulated_receipts where booking_id=$1', [id])).rows[0]
    requireThat(
      receipt.kind === kind && receipt.total === b.sales,
      'RECEIPT',
      'Istniejący dokument wymaga uzgodnienia.',
    )
    return receipt
  },
}
