import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { coreSchemas, type CoreInputs, type CoreOutputs } from '@rive/shared/core'
import { database, pool, transaction } from '../db.js'
import { coreActions, seedCore } from './index.js'

const schema = 'core_test_' + randomUUID().replaceAll('-', '')
const now = '2027-01-01T10:00:00Z'
const actor = 'test-staff'
const guest = {
  from: '2027-02-10',
  to: '2027-02-12',
  guests: 2,
  name: 'Test A',
  email: 'a@example.test',
  pool: 'studio',
  method: 'fast',
  total: 100_000,
  terms: 'local-v1',
} as const

async function isolated<T>(work: (db: PoolClient) => Promise<T>) {
  assert.equal(database, 'rive_test', 'Core tests only run in the dedicated test database')
  return transaction(async (db) => {
    await db.query('SET LOCAL search_path = ' + schema + ',public')
    return work(db)
  })
}

function run<K extends keyof CoreInputs>(key: K, input: CoreInputs[K], at = now): Promise<CoreOutputs[K]> {
  return isolated((db) => {
    return coreActions[key](db, coreSchemas[key].parse(input) as CoreInputs[K], { actor, now: new Date(at) })
  })
}

before(async () => {
  assert.equal(database, 'rive_test')
  await transaction(async (db) => {
    await db.query('CREATE SCHEMA ' + schema)
    await db.query('SET LOCAL search_path = ' + schema + ',public')
    // Keep references from 020_operations inside this isolated schema.
    await db.query('CREATE TABLE "user" (id text PRIMARY KEY)')
    for (const name of [
      '010_core',
      '020_operations',
      '030_original_deposit',
      '031_spa_limits',
      '032_unique_active',
      '050_catalog',
    ]) {
      await db.query(readFileSync(new URL('../../migrations/' + name + '.sql', import.meta.url), 'utf8'))
    }
    await seedCore(db, { actor, now: new Date(now) })
  })
})
after(async () => {
  try {
    assert.equal(database, 'rive_test')
    await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
  } finally {
    await pool.end()
  }
})

test('R01 six guests can book the large chalet independently of the apartment', async () => {
  const period = { from: '2027-09-11', to: '2027-09-13', guests: 6 }
  const { offers } = await run('availability', period)
  assert.deepEqual(offers.map((offer) => offer.pool).sort(), ['apartament', 'chalet'])
  const chalet = offers.find((offer) => offer.pool === 'chalet')!
  const booking = await run('reserve', { ...guest, ...period, pool: chalet.pool, total: chalet.total })
  assert.equal(booking.pool, 'chalet')
  const after = await run('availability', period)
  assert.deepEqual(after.offers.filter((offer) => offer.available).map((offer) => offer.pool), ['apartament'])
  await assert.rejects(run('reserve', { ...guest, ...period, pool: 'cabin' }), { code: 'POOL' })
})

test('R01 last studio has a single winner, immutable price, capacity and inventory guards', async () => {
  const quote = await run('availability', { from: guest.from, to: guest.to, guests: 2 })
  const studio = quote.offers.find((o) => o.pool === 'studio')
  assert.deepEqual(studio, {
    name: 'Studio',
    pool: 'studio',
    nightly: 50_000,
    total: 100_000,
    deposit: 30_000,
    capacity: 2,
    available: true,
  })
  await assert.rejects(run('reserve', { ...guest, total: 99_999 }), { code: 'PRICE' })
  await assert.rejects(run('reserve', { ...guest, guests: 3 }), { code: 'POOL' })
  const results = await Promise.allSettled([run('reserve', guest), run('reserve', guest)])
  const winner = results.find((r) => r.status === 'fulfilled')
  const loser = results.find((r) => r.status === 'rejected')
  assert.ok(winner)
  assert.equal(loser?.reason.code, 'UNAVAILABLE')
  const { id, expiresAt } = winner.value
  assert.equal(expiresAt, '2027-01-01T12:00:00.000Z')
  await assert.rejects(
    isolated((db) =>
      db.query(
        `INSERT INTO bookings
    (source,pool,guest_name,guests,starts_on,ends_on,status,method,terms,total,deposit,created_at,inventory_id)
    SELECT source,pool,guest_name,guests,starts_on,ends_on,'confirmed',method,terms,total,deposit,created_at,inventory_id
    FROM bookings WHERE id=$1`,
        [id],
      ),
    ),
    { code: '23P01' },
  )
  await isolated((db) => db.query("UPDATE room_types SET nightly=65000 WHERE id='studio'"))
  const callback = { id, amount: 30_000, method: 'fast', reference: 'quick-001' } as const
  const [a, b] = await Promise.all([run('payment', callback), run('payment', callback)])
  assert.equal(a.total, 100_000)
  assert.equal(b.sales, 100_000)
  assert.equal(b.paid, 30_000)
  assert.equal(b.entries.length, 2)
  assert.equal(b.status, 'confirmed')
  await isolated((db) => db.query("UPDATE room_types SET nightly=50000 WHERE id='studio'"))
})

test('R02 Warsaw date boundaries, delayed callbacks, 24-hour transfer, resale, manual phone', async () => {
  const dates = { from: '2027-01-02', to: '2027-01-04' }
  const time = '2027-01-01T23:01:00Z'
  const availability = await run('availability', { ...dates, guests: 2 }, time)
  assert.ok(availability.sameDay)
  await assert.rejects(run('reserve', { ...guest, ...dates, method: 'transfer' }, time), { code: 'SAME_DAY' })
  const hold = await run('reserve', { ...guest, ...dates }, time)
  assert.equal(hold.expiresAt, '2027-01-02T01:01:00.000Z')
  const later = '2027-01-02T01:02:00Z'
  assert.equal((await run('expire', {}, later)).count >= 1, true)
  assert.equal((await run('expire', {}, later)).count, 0)
  const timely = await run(
    'payment',
    { id: hold.id, method: 'fast', amount: 30_000, reference: 'delayed', paidAt: '2027-01-02T01:00:00Z' },
    later,
  )
  assert.equal(timely.status, 'confirmed')
  const long = { from: '2027-03-01', to: '2027-03-03' }
  const transfer = await run('reserve', { ...guest, ...long, method: 'transfer' })
  assert.equal(transfer.expiresAt, '2027-01-02T10:00:00.000Z')
  const after = '2027-01-02T10:01:00Z'
  const phone = await run('reserve', { ...guest, ...long, method: 'phone' }, after)
  assert.deepEqual([phone.status, phone.deposit, phone.balance], ['confirmed', 0, 100_000])
  const late = await run(
    'payment',
    { id: transfer.id, amount: 30_000, method: 'transfer', reference: 'late', restore: true },
    after,
  )
  assert.deepEqual([late.status, late.paid, late.sales], ['exception', 30_000, 0])
  assert.equal((await run('booking', { id: phone.id }, after)).status, 'confirmed')
  const cancelled = await run('cancel', { id: phone.id }, after)
  assert.equal(cancelled.balance, 0)
  const retry = await run('reserve', { ...guest, ...long, method: 'transfer' }, after)
  const restored = await run(
    'payment',
    { id: retry.id, amount: 30_000, method: 'transfer', reference: 'restore', restore: true },
    '2027-01-03T11:00:00Z',
  )
  assert.equal(restored.status, 'confirmed')
})

test('R03 OTA identity, change/cancel, manual update and conflict do not disturb direct stay', async () => {
  const period = { from: '2027-02-18', to: '2027-02-20' }
  const direct = await run('reserve', { ...guest, ...period, method: 'phone' })
  const input = {
    ...period,
    name: 'Test Booking',
    guests: 2,
    pool: 'studio',
    externalRef: 'OTA-TEST-001',
    action: 'create',
    revision: 1,
  } as const
  const [a, b] = await Promise.all([run('ota', input), run('ota', input)])
  assert.equal(a.id, b.id)
  assert.deepEqual([a.status, a.roomId, a.sales], ['conflict', null, 0])
  const change = await run('ota', {
    externalRef: input.externalRef,
    action: 'change',
    revision: 2,
    from: '2027-02-12',
    to: '2027-02-14',
  })
  assert.deepEqual([change.id, change.status, change.sales], [a.id, 'confirmed', 100_000])
  assert.equal((await run('ota', { ...input, action: 'change' })).from, change.from)
  const cancelled = await run('ota', { externalRef: input.externalRef, action: 'cancel', revision: 3 })
  assert.deepEqual([cancelled.status, cancelled.sales], ['cancelled', 0])
  const update = await run('manualUpdate', { pool: 'studio', ...period, nightly: 50_000, available: 0 })
  assert.equal(update.actor, actor)
  const data = await run('dashboard', {})
  assert.equal(data.bookings.filter((b) => b.externalRef === input.externalRef).length, 1)
  assert.equal(data.updates[0].id, update.id)
  assert.equal(data.bookings.find((b) => b.id === direct.id)?.status, 'confirmed')
  assert.equal(
    (await run('availability', { ...period, guests: 2 })).offers.find((o) => o.pool === 'studio')?.available,
    false,
  )
})

test('R04/R06 independent check-in/checkout, allocation, idempotency, corrections and source reconciliation', async () => {
  const { id } = await run('reserve', { ...guest, from: '2027-02-20', to: '2027-02-22' })
  await run('payment', { id, method: 'fast', amount: 30_000, reference: 'r04-deposit' })
  const at = '2027-02-20T12:00:00Z'
  await run('roomStatus', { roomId: 'S01', status: 'dirty' }, at)
  await assert.rejects(run('checkIn', { id }, at), { code: 'DIRTY' })
  const checked = await run('checkIn', { id, override: true }, at)
  assert.deepEqual([checked.status, checked.roomId], ['checked_in', 'S01'])
  const pos = { id, amount: 4000, category: 'pos', reference: 'pos-001', label: 'Zakup' } as const
  await run('charge', pos, at)
  await run('charge', pos, at)
  await assert.rejects(run('charge', { ...pos, amount: 5000 }, at), { code: 'REFERENCE_CONFLICT' })
  const bill = await run(
    'charge',
    { id, amount: 8000, category: 'massage', reference: 'massage-001', label: 'Masaż' },
    at,
  )
  assert.deepEqual([bill.sales, bill.paid, bill.balance], [112_000, 30_000, 82_000])
  const primary = bill.entries.find((e) => e.category === 'stay')!
  const split = await run('allocate', { id, originalId: primary.id, payer: 'Test B', amount: 41_000 }, at)
  assert.deepEqual({ ...split.balances }, { 'Test A': 41_000, 'Test B': 41_000 })
  await assert.rejects(run('checkOut', { id }, at), { code: 'BALANCE' })
  await run('payment', { id, method: 'cash', amount: 41_000, reference: 'test-A' }, at)
  const paid = await run(
    'payment',
    { id, method: 'card', payer: 'Test B', amount: 41_000, reference: 'test-B' },
    at,
  )
  assert.equal(paid.balance, 0)
  await run('closeFolio', { id }, at)
  await assert.rejects(run('charge', { ...pos, reference: 'new' }, at), { code: 'CLOSED' })
  const out = await run('checkOut', { id }, at)
  assert.ok(out.closed)
  assert.equal((await run('dashboard', {}, at)).rooms.find((r) => r.id === 'S01')?.status, 'dirty')
  const p = paid.entries.find((e) => e.category === 'pos')!
  const adjusted = await run(
    'correct',
    { id, originalId: p.id, amount: 1000, reason: 'Pomyłka', reference: 'minus' },
    at,
  )
  assert.deepEqual([adjusted.closed, adjusted.balance], [false, -1000])
  assert.equal(adjusted.entries.find((e) => e.id === p.id)?.amount, 4000)
  const cash = paid.entries.find((e) => e.category === 'cash')!
  const refund = { id, originalId: cash.id, amount: 1000, reason: 'Zwrot', reference: 'cash-back' }
  await run('correct', refund, at)
  await run('correct', refund, at)
  await run('closeFolio', { id }, at)
  await assert.rejects(
    isolated((db) => db.query('UPDATE folio_entries SET amount=1 WHERE id=$1', [p.id])),
    /append-only/,
  )
  const report = await run('report', { from: '2027-02-20', to: '2027-02-21' }, at)
  assert.deepEqual(
    [report.corrections, report.refunds, report.paid, report.sales],
    [1000, 1000, 81_000, 11_000],
  )
  const history = (await run('report', {})).entries.filter((e) => e.bookingId === id)
  assert.equal(history.filter((e) => e.deposit).length, 1)
  assert.equal(history.filter((e) => e.kind === 'refund').length, 1)
  assert.equal(history.find((e) => e.originalId === p.id)?.actor, actor)
})

test('R05 separate planned/actual counts, priority, minute billing, pause, release and capacity exceptions', async () => {
  const day = '2027-02-15'
  const group = { day, time: '10:00', name: 'Group', phone: '000000000', minutes: 120, guests: 39 } as const
  await run('spaReserve', group)
  const finalSeat = { ...group, guests: 1, time: '11:00' }
  const results = await Promise.allSettled([run('spaReserve', finalSeat), run('spaReserve', finalSeat)])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(results.find((r) => r.status === 'rejected')?.reason.code, 'CAPACITY')
  await run('spaReserve', { ...finalSeat, override: true })
  const party = await run('spaReserve', { ...group, guests: 2, time: '15:00' })
  const at = '2027-02-15T14:00:00Z'
  const before = await run('dashboard', {}, at)
  const [a, b] = before.visits.filter((v) => v.bookingId === party.id)
  assert.equal(before.occupancy, 0)
  await run('spaEnter', { visitId: a.id }, at)
  await run('spaEnter', { visitId: b.id }, '2027-02-15T14:20:00Z')
  await run('spaPause', { visitId: a.id }, '2027-02-15T14:30:00Z')
  assert.equal((await run('dashboard', {}, '2027-02-15T14:35:00Z')).occupancy, 1)
  await run('spaResume', { visitId: a.id }, '2027-02-15T14:40:00Z')
  const first = await run('spaExit', { visitId: a.id }, '2027-02-15T15:00:00Z')
  assert.deepEqual([first.status, first.sales], ['checked_in', 5000])
  const second = await run(
    'spaExit',
    { visitId: b.id, exitedAt: '2027-02-15T15:20:00Z', reason: 'Korekta czasu' },
    '2027-02-15T15:30:00Z',
  )
  assert.deepEqual([second.status, second.sales], ['checked_out', 11_000])
  await assert.rejects(run('spaExit', { visitId: b.id }, '2027-02-15T15:35:00Z'), { code: 'VISIT' })
})

test('R05 package cutoff, early exit, overtime, public pool and event impact', async () => {
  const day = '2027-02-16'
  const group = {
    day,
    time: '17:00',
    minutes: 240,
    package: true,
    guests: 1,
    name: 'Time',
    phone: '000000000',
  } as const
  await assert.rejects(run('spaReserve', { ...group, time: '17:01' }), { code: 'OPENING' })
  const fixed = await run('spaReserve', group)
  const overtime = await run('spaReserve', { ...group, time: '14:00' })
  const views = await run('dashboard', {})
  const lateId = views.visits.find((v) => v.bookingId === overtime.id)!.id
  const earlyId = views.visits.find((v) => v.bookingId === fixed.id)!.id
  await run('spaEnter', { visitId: lateId }, '2027-02-16T13:00:00Z')
  await run('spaEnter', { visitId: earlyId }, '2027-02-16T16:00:00Z')
  const early = await run('spaExit', { visitId: earlyId }, '2027-02-16T16:30:00Z')
  const late = await run('spaExit', { visitId: lateId }, '2027-02-16T17:05:00Z')
  assert.deepEqual([early.sales, late.sales], [15_000, 15_500])
  const eventDay = '2027-04-04'
  await isolated((db) =>
    db.query(
      "INSERT INTO spa_limits VALUES ('demo', '2027-04-04T10:00:00+02:00', '2027-04-04T20:00:00+02:00', 40)",
    ),
  )
  assert.equal((await run('spaAvailability', { day: eventDay })).available, true)
  await run('spaReserve', { ...group, day: eventDay, minutes: 60, time: '20:00', package: false, guests: 40 })
  assert.equal((await run('spaAvailability', { day: eventDay })).available, false)
})

test('R05 no-show grace and walk-in forecast do not truncate actual time', async () => {
  const visit = await run('spaReserve', {
    day: '2027-04-05',
    time: '15:00',
    minutes: 60,
    name: 'N',
    phone: '000000000',
    guests: 1,
  })
  const first = await run('dashboard', {}, '2027-04-05T14:01:00Z')
  assert.ok(first.visits.find((v) => v.bookingId === visit.id)?.late)
  await run('expire', {}, '2027-04-05T14:15:00Z')
  assert.equal((await run('booking', { id: visit.id }, '2027-04-05T14:15:00Z')).status, 'cancelled')
  const start = '2027-04-05T15:13:00Z'
  const entry = await run('spaWalkIn', { phone: '000000000' }, start)
  const detail = await run('dashboard', {}, '2027-04-05T18:13:00Z')
  const current = detail.visits.find((v) => v.bookingId === entry.id)!
  assert.ok(current.overrun)
  assert.equal(detail.occupancy, 1)
  const done = await run('spaExit', { visitId: current.id }, '2027-04-05T18:30:00Z')
  assert.equal(done.sales, 19700)
})

test('Adjacent arrivals wait for checkout, room swaps are atomic, and blocks preserve existing commitments', async () => {
  const arrive = {
    ...guest,
    from: '2027-01-01',
    to: '2027-01-03',
    pool: 'apartament',
    method: 'phone',
    total: 150_000,
  } as const
  const counter = await run('reserve', arrive)
  await assert.rejects(run('checkIn', { id: counter.id, roomId: 'A02' }), { code: 'OCCUPIED' })
  const data = await run('dashboard', {})
  const beta = data.bookings.find((b) => b.name === 'Gość Beta')!
  const alpha = data.bookings.find((b) => b.name === 'Gość Alfa')!
  await run('checkOut', { id: beta.id })
  await run('checkIn', { id: counter.id, roomId: 'A02', override: true })
  await run('checkIn', { id: alpha.id })
  await assert.rejects(run('assignRoom', { id: alpha.id, roomId: 'A02' }), { code: 'UNAVAILABLE' })
  const swapped = await run('assignRoom', { id: alpha.id, roomId: 'A02', swapId: counter.id })
  assert.equal(swapped.roomId, 'A02')
  assert.equal((await run('booking', { id: counter.id })).roomId, 'A01')
  await run('roomStatus', { roomId: 'A02', blockedUntil: '2027-01-10T10:00:00Z' })
  assert.ok((await run('dashboard', {})).alerts.some((a) => a.includes('Blokada jednostki A02')))
  assert.equal((await run('booking', { id: alpha.id })).status, 'checked_in')
  await run('roomStatus', { roomId: 'A02', blockedUntil: null })
})

test('Repricing preserves overpayments, cancelled stays keep their original purchase and refund trail', async () => {
  const long = await run('reserve', { ...guest, from: '2027-05-01', to: '2027-05-11', total: 500_000 })
  const id = long.id
  const paid = await run('payment', { id, method: 'fast', amount: 150_000, reference: 'long-deposit' })
  assert.equal(paid.balance, 350_000)
  assert.deepEqual(await run('reprice', { id, from: '2027-05-02', to: '2027-05-03' }), {
    available: true,
    total: 50_000,
  })
  const shortened = await run('reschedule', { id, from: '2027-05-02', to: '2027-05-03', total: 50_000 })
  assert.deepEqual([shortened.deposit, shortened.paid, shortened.balance], [150_000, 150_000, -100_000])
  const cancelled = await run('cancel', { id })
  assert.deepEqual([cancelled.paid, cancelled.balance, cancelled.sales], [150_000, -150_000, 0])
  const { rows } = await isolated((db) =>
    db.query('SELECT total,terms FROM booking_terms WHERE booking_id=$1 ORDER BY id', [id]),
  )
  assert.deepEqual(rows[0], { total: 500_000, terms: 'local-v1' })
  const receipt = cancelled.entries.find((e) => e.deposit)!
  await run('correct', {
    id,
    originalId: receipt.id,
    amount: 150_000,
    reason: 'Zwrot ręczny',
    reference: 'refund-1',
  })
  assert.equal((await run('closeFolio', { id })).balance, 0)
})

test('Unmatched OTA cannot take priority over an existing web hold or confirmed arrival', async () => {
  const dates = { from: '2027-06-10', to: '2027-06-12' }
  const b = await run('reserve', { ...guest, ...dates })
  const ota = await run('ota', {
    ...dates,
    action: 'create',
    externalRef: 'OTA-TEST-002',
    guests: 2,
    name: 'Delta',
    pool: 'studio',
  })
  assert.equal(ota.status, 'conflict')
  const paid = await run('payment', { id: b.id, method: 'fast', amount: b.deposit, reference: 'before-ota' })
  assert.equal(paid.status, 'confirmed')
  const arrived = await run('checkIn', { id: b.id, override: true }, '2027-06-10T10:00:00Z')
  assert.equal(arrived.roomId, 'S01')
  const relocated = await run('assignRoom', { id: ota.id, roomId: 'A01' }, '2027-06-10T10:00:00Z')
  assert.equal(relocated.status, 'confirmed')
  await run('checkOut', { id: b.id, override: true }, '2027-06-11T11:00:00Z')
})

test('A paused visit reserves only its planned window and resuming afterwards checks capacity', async () => {
  const day = '2027-07-12'
  const first = await run('spaReserve', {
    day,
    time: '10:00',
    minutes: 60,
    name: 'Alfa',
    phone: '000000000',
    guests: 1,
  })
  await run('spaReserve', { day, time: '10:00', minutes: 60, name: 'Beta', phone: '000000000', guests: 39 })
  await run('spaReserve', { day, time: '11:00', minutes: 120, name: 'Gamma', phone: '000000000', guests: 40 })
  const at = '2027-07-12T08:00:00Z'
  const visitId = (await run('dashboard', {}, at)).visits.find((v) => v.bookingId === first.id)!.id
  await run('spaEnter', { visitId }, at)
  const paused = '2027-07-12T08:20:00Z'
  await run('spaPause', { visitId }, paused)
  await assert.rejects(run('spaWalkIn', { name: 'Delta' }, paused), { code: 'CAPACITY' })
  await assert.rejects(run('spaResume', { visitId }, '2027-07-12T09:00:00Z'), { code: 'CAPACITY' })
  const charged = await run('spaExit', { visitId }, '2027-07-12T09:00:00Z')
  assert.equal(charged.sales, 2000)
})

test('A simultaneous POS add and closure cannot leave an unpaid sale on a closed folio', async () => {
  const { id } = await run('reserve', { ...guest, method: 'phone', from: '2027-08-03', to: '2027-08-05' })
  await run('payment', { id, reference: 'racing-cash', amount: 100_000, method: 'cash' })
  const purchase = { id, amount: 4000, category: 'pos', reference: 'racing-sale', label: 'Lunch' } as const
  const results = await Promise.allSettled([run('charge', purchase), run('closeFolio', { id })])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  const b = await run('booking', { id })
  assert.equal(b.closed ? b.balance === 0 : b.balance === 4000, true)
  assert.equal(b.entries.filter((e) => e.category === 'pos').length, b.closed ? 0 : 1)
})

test('Payment references are global, POS settlement is atomic and voucher reversals require reconciliation', async () => {
  const first = await run('reserve', { ...guest, method: 'phone', from: '2027-09-01', to: '2027-09-03' })
  const second = await run('reserve', { ...guest, method: 'phone', from: '2027-09-04', to: '2027-09-06' })
  const charge = {
    id: first.id,
    category: 'pos',
    amount: 4000,
    paid: 'card',
    reference: 'r04-lunch',
    label: 'Lunch',
  } as const
  const [a, b] = await Promise.all([run('charge', charge), run('charge', charge)])
  assert.deepEqual([a.balance, b.balance, b.paid, b.entries.length], [100_000, 100_000, 4000, 3])
  const receipt = { amount: 2000, reference: 'voucher-redeemed', method: 'voucher' } as const
  const paid = await run('payment', { id: first.id, ...receipt })
  await assert.rejects(run('payment', { id: second.id, ...receipt }), { code: 'REFERENCE_CONFLICT' })
  const redeem = paid.entries.find((e) => e.category === 'voucher')!
  await assert.rejects(
    run('correct', {
      id: first.id,
      originalId: redeem.id,
      reason: 'Korekta',
      amount: 2000,
      reference: 'adjust-voucher',
    }),
    { code: 'VOUCHER' },
  )
  assert.equal((await run('booking', { id: second.id })).paid, 0)
})

test('Day SPA exit can select a checked-in stay without duplicating or moving the source visit', async () => {
  const at = '2027-10-11T09:00:00Z'
  const exit = '2027-10-11T10:22:00Z'
  const { id: targetId } = await run(
    'reserve',
    { ...guest, method: 'phone', from: '2027-10-11', to: '2027-10-13' },
    at,
  )
  const day = await run('spaWalkIn', { name: 'Gość SPA' }, at)
  const { visits } = await run('dashboard', {}, at)
  const visitId = visits.find((v) => v.bookingId === day.id)!.id
  for (const invalidTarget of [targetId, day.id]) {
    await assert.rejects(run('spaExit', { visitId, targetId: invalidTarget }, exit), { code: 'TARGET' })
  }
  assert.equal((await run('dashboard', {}, exit)).occupancy, 1)
  await run('checkIn', { id: targetId, override: true }, at)
  const results = await Promise.allSettled([
    run('spaExit', { visitId, targetId }, exit),
    run('spaExit', { visitId, targetId }, exit),
  ])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  const source = await run('booking', { id: day.id }, exit)
  const target = await run('booking', { id: targetId }, exit)
  assert.deepEqual([source.status, source.balance, source.entries.length], ['checked_out', 0, 0])
  assert.deepEqual([target.status, target.balance, target.entries.length], ['checked_in', 108200, 2])
  assert.equal(target.entries.find((e) => e.reference === 'visit:' + visitId)?.amount, 8200)
  const after = await run('dashboard', {}, exit)
  assert.equal(after.occupancy, 0)
  assert.equal(after.visits.find((v) => v.id === visitId)?.chargeBookingId, targetId)
  await run('payment', { id: targetId, amount: 108200, method: 'cash', reference: 'spa-checkout' }, exit)
  await run('closeFolio', { id: targetId }, exit)
  const extra = await run('spaWalkIn', { name: 'Gość SPA' }, exit)
  const active = (await run('dashboard', {}, exit)).visits.find((v) => v.bookingId === extra.id)!
  await assert.rejects(run('spaExit', { visitId: active.id, targetId }, '2027-10-11T10:30:00Z'), {
    code: 'TARGET',
  })
  const own = await run('spaExit', { visitId: active.id }, '2027-10-11T10:30:00Z')
  assert.equal(own.balance, 800)
})

test('Staff calendar uses the same nightly inventory, holds, blocks and OTA conflicts without guest data', async () => {
  const from = '2027-11-28'
  const stay = { ...guest, from, to: '2027-11-30' }
  const reserved = await run('reserve', stay)
  const { days } = await run('calendar', { from })
  assert.equal(days.length, 14)
  assert.deepEqual(days[0], {
    day: from,
    studio: 0,
    apartament: 2,
    double: 1,
    standard: 1,
    garden: 1,
    deluxe: 1,
    cabin: 1,
    chalet: 1,
  })
  assert.equal(days[1].studio, 0)
  assert.equal(days[2].studio, 1)
  assert.equal(days.at(-1)?.day, '2027-12-11')
  const expired = await run('calendar', { from }, reserved.expiresAt!)
  assert.equal(expired.days[0].studio, 1)
  await run('roomStatus', { roomId: 'A02', blockedUntil: '2027-11-29T22:59:00Z' })
  const blocked = await run('calendar', { from })
  assert.deepEqual(
    blocked.days.slice(0, 3).map((d) => d.apartament),
    [1, 1, 2],
  )
  await run('reserve', { ...stay, pool: 'apartament', method: 'phone', total: 150000 })
  const conflict = await run('ota', {
    action: 'create',
    externalRef: 'CAL-OTA',
    from,
    to: stay.to,
    guests: 2,
    name: 'Test',
    pool: 'apartament',
  })
  assert.equal(conflict.status, 'conflict')
  await run('roomStatus', { roomId: 'A02', blockedUntil: null })
  const guarded = await run('calendar', { from })
  assert.equal(guarded.days[0].apartament, 0)
  const availability = await run('availability', { from, to: stay.to, guests: 2 })
  assert.equal(availability.offers.find((o) => o.pool === 'apartament')?.available, false)
})

test('C03 local-v1 gates changed checkout terms per pool and honors accepted holds', async () => {
  const held = await run('reserve', { ...guest, from: '2028-01-01', to: '2028-01-03' })
  const newDates = { from: '2028-01-12', to: '2028-01-14' }
  const reprice = { id: held.id, ...newDates }
  const setPolicy = (percent: number, fast: number, transfer: number) =>
    isolated((db) =>
      db.query("UPDATE room_types SET deposit_percent=$1,fast_hours=$2,transfer_hours=$3 WHERE id='studio'", [
        percent,
        fast,
        transfer,
      ]),
    )
  try {
    await setPolicy(40, 2, 24)
    const confirmed = await run('payment', {
      id: held.id,
      method: 'fast',
      reference: 'local-v1-prior',
      amount: held.deposit,
    })
    assert.deepEqual([confirmed.status, confirmed.paid, confirmed.total], ['confirmed', 30_000, 100_000])
    for (const [percent, fast, transfer] of [
      [40, 2, 24],
      [30, 3, 24],
      [30, 2, 48],
    ]) {
      await setPolicy(percent, fast, transfer)
      const search = await run('availability', { ...newDates, guests: 2 })
      assert.ok(!search.offers.some((o) => o.pool === 'studio'))
      assert.ok(search.offers.some((o) => o.pool === 'apartament' && o.available))
      for (const method of ['fast', 'transfer'] as const) {
        await assert.rejects(run('reserve', { ...guest, ...newDates, method }), { code: 'TERMS' })
      }
      await assert.rejects(run('reprice', reprice), { code: 'TERMS' })
      await assert.rejects(run('reschedule', { ...reprice, total: 100_000 }), { code: 'TERMS' })
    }
    const original = await run('booking', { id: held.id })
    assert.deepEqual([original.from, original.to, original.entries.length], [held.from, held.to, 2])
    const phone = await run('reserve', { ...guest, method: 'phone', from: '2028-01-16', to: '2028-01-18' })
    assert.deepEqual([phone.status, phone.deposit], ['confirmed', 0])
  } finally {
    await setPolicy(30, 2, 24)
  }
  assert.deepEqual(await run('reprice', reprice), { available: true, total: 100_000 })
})

test('CAT-01 upgrade retains earlier tariffs, existing SPA settings and current room prices', async () => {
  const legacy = schema + '_legacy'
  await isolated(async (db) => {
    await db.query('CREATE SCHEMA ' + legacy)
    await db.query('SET LOCAL search_path = ' + legacy + ',public')
    await db.query('CREATE TABLE "user" (id text PRIMARY KEY)')
    for (const name of ['010_core', '020_operations']) {
      await db.query(readFileSync(new URL('../../migrations/' + name + '.sql', import.meta.url), 'utf8'))
    }
    await db.query(`INSERT INTO room_types (id,name,capacity,nightly)
      VALUES ('studio','Studio',2,39000),('apartament','Apartament',4,75000);
      UPDATE room_types SET nightly=51000 WHERE id='studio';
      UPDATE catalog_history SET at=CASE WHEN nightly=39000 THEN '2026-10-01'::timestamptz ELSE '2026-12-20'::timestamptz END;
      INSERT INTO spa_tariff (opens,closes,capacity,minute_rate,package_price)
        VALUES ('10:00','21:00',40,95,16000)`)
    await db.query(readFileSync(new URL('../../migrations/050_catalog.sql', import.meta.url), 'utf8'))
    const { items } = await coreActions.catalog(db, {}, { actor, now: new Date(now) })
    assert.equal(items.length, 6)
    const studio = items.find((item) => item.id === 'studio')!
    assert.deepEqual([studio.version, studio.amount, studio.lowest], [2, 51000, 39000])
    assert.equal(items.find((item) => item.id === 'minute')?.amount, 95)
    assert.equal(items.find((item) => item.id === 'package')?.amount, 16000)
    await db.query('DROP SCHEMA ' + legacy + ' CASCADE')
  })
})

test('CAT-01 optimistic price changes preserve the carried-in minimum and immutable provenance', async () => {
  const id = 'tea'
  const read = async (at: string) => (await run('catalog', {}, at)).items.find((item) => item.id === id)!
  const edit = (amount: number, version: number, at: string) => run('setPrice', { id, amount, version }, at)
  await edit(400, 1, '2027-01-02T10:00:00Z')
  await edit(700, 2, '2027-01-10T10:00:00Z')
  const when = '2027-02-02T10:00:00Z'
  const result = await Promise.allSettled([edit(1400, 3, when), edit(1500, 3, when)])
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(result.find((r) => r.status === 'rejected')?.reason.code, 'PRICE_CHANGED')
  const current = await read('2027-02-10T10:00:00Z')
  assert.deepEqual([current.lowest, current.version], [700, 4])
  assert.equal((await read('2027-03-04T10:00:00Z')).lowest, current.amount)
  const { rows } = await isolated((db) =>
    db.query('SELECT actor,at FROM catalog_prices WHERE id=$1 AND version=4', [id]),
  )
  assert.deepEqual(rows, [{ actor, at: new Date(when) }])
  await assert.rejects(
    isolated((db) => db.query('UPDATE catalog_prices SET amount=1 WHERE id=$1', [id])),
    /append-only/,
  )
  await assert.rejects(edit(1100, 3, when), { code: 'PRICE_CHANGED' })
})

test('CAT-01 price edits affect new offers and leave accepted stays and active SPA visits intact', async () => {
  const at = '2027-05-04T10:00:00Z'
  const day = '2027-05-04'
  const { items } = await run('catalog', {}, at)
  const edit = (id: string, amount: number) =>
    run('setPrice', { id, amount, version: items.find((item) => item.id === id)!.version }, at)
  const prior = await run('reserve', { ...guest, from: '2028-04-04', to: '2028-04-06' }, at)
  const current = await run('spaWalkIn', { name: 'Pakiet pierwszy', package: true }, at)
  await assert.rejects(edit('studio', 1), { code: 'AMOUNT' })
  await assert.rejects(edit('minute', 10001), { code: 'AMOUNT' })
  await edit('studio', 60000)
  await edit('minute', 125)
  await edit('package', 17000)
  const changed = await run('availability', { from: '2028-05-01', to: '2028-05-03', guests: 2 }, at)
  assert.equal(changed.offers.find((offer) => offer.pool === 'studio')?.total, 120000)
  await assert.rejects(run('reserve', { ...guest, from: '2028-05-01', to: '2028-05-03' }, at), {
    code: 'PRICE',
  })
  const outOfRange = await run('availability', { from: '2028-05-01', to: '9999-12-31', guests: 2 }, at)
  assert.equal(outOfRange.offers.length, 0)
  const paid = await run(
    'payment',
    { id: prior.id, amount: 30000, method: 'fast', reference: 'protected-deposit' },
    at,
  )
  assert.deepEqual([paid.sales, paid.paid, paid.total], [100000, 30000, 100000])
  const spa = await run('spaAvailability', { day }, at)
  assert.deepEqual([spa.minuteRate, spa.packagePrice], [125, 17000])
  const second = await run('spaWalkIn', { name: 'Pakiet drugi', package: true }, at)
  const visits = (await run('dashboard', {}, at)).visits
  const exit = (id: string) =>
    run('spaExit', { visitId: visits.find((v) => v.bookingId === id)!.id }, '2027-05-04T14:05:00Z')
  assert.equal((await exit(current.id)).sales, 15500)
  assert.equal((await exit(second.id)).sales, 17625)
})

test('POS-01 server-priced product, paid-now and deferred settlement, stale quote, sale replay and closure', async () => {
  const b = await run('reserve', {
    ...guest,
    pool: 'apartament',
    method: 'phone',
    from: '2028-06-05',
    to: '2028-06-07',
    total: 150000,
  })
  const sale = {
    id: b.id,
    productId: 'coffee',
    quantity: 2,
    version: 1,
    paid: 'card',
    payer: 'Drugi gość',
    reference: 'coffee-a',
  } as const
  assert.ok(!coreSchemas.sellProduct.safeParse({ ...sale, amount: 1 }).success)
  assert.ok(!coreSchemas.sellProduct.safeParse({ ...sale, quantity: 0 }).success)
  await assert.rejects(run('sellProduct', { ...sale, productId: 'minute' }), { code: 'PRODUCT' })
  const [first, retry] = await Promise.all([run('sellProduct', sale), run('sellProduct', sale)])
  for (const posted of [first, retry]) {
    assert.deepEqual(
      [posted.sales, posted.paid, posted.balance, posted.balances[sale.payer]],
      [152400, 2400, 150000, 0],
    )
    assert.equal(posted.entries.filter((entry) => entry.category === 'pos').length, 1)
    assert.equal(posted.entries.find((entry) => entry.category === 'pos')?.label, 'Kawa × 2')
  }
  await run('setPrice', { id: 'coffee', version: 1, amount: 1400 })
  assert.equal((await run('sellProduct', sale)).entries.length, 3)
  await assert.rejects(run('sellProduct', { ...sale, quantity: 1 }), { code: 'REFERENCE_CONFLICT' })
  await assert.rejects(run('sellProduct', { ...sale, reference: 'coffee-b' }), { code: 'PRICE_CHANGED' })
  await assert.rejects(
    run('charge', {
      id: b.id,
      label: 'Kawa × 2',
      reference: sale.reference,
      payer: sale.payer,
      paid: 'card',
      amount: 2400,
      category: 'pos',
    }),
    { code: 'REFERENCE_CONFLICT' },
  )
  const deferred = { ...sale, version: 2, paid: undefined, payer: undefined, reference: 'coffee-b' }
  const added = await run('sellProduct', deferred)
  assert.deepEqual([added.balance, added.sales, added.paid], [152800, 155200, 2400])
  const { rows } = await isolated((db) =>
    db.query(`SELECT s.reference,s.quantity,s.version,p.amount FROM product_sales s
    JOIN catalog_prices p ON p.id=s.product_id AND p.version=s.version WHERE s.product_id='coffee' ORDER BY s.version`),
  )
  assert.deepEqual(rows, [
    { reference: 'sale:coffee-a', quantity: 2, version: 1, amount: 1200 },
    { reference: 'sale:coffee-b', quantity: 2, version: 2, amount: 1400 },
  ])
  await assert.rejects(
    isolated((db) => db.query("DELETE FROM product_sales WHERE reference='sale:coffee-a'")),
    /append-only/,
  )
  await run('payment', { id: b.id, method: 'cash', amount: added.balance, reference: 'coffee-final' })
  await run('closeFolio', { id: b.id })
  assert.equal((await run('sellProduct', sale)).closed, true)
  await assert.rejects(run('sellProduct', { ...deferred, reference: 'coffee-c' }), { code: 'CLOSED' })
})
