import type { PoolClient } from 'pg'
import type { Booking, CoreInputs, PoolId } from '@rive/shared/core'
import {
  type Action,
  type Context,
  checkDates,
  hour,
  localDay,
  lockInventory,
  nights,
  recordTerms,
  requireThat,
  rooms,
} from './common.js'
import { append, getBooking, postStay, replaceStay, replay } from './ledger.js'

interface Stay {
  from: string
  to: string
  guests: number
}
interface Price {
  name: string
  capacity: number
  nightly: number
  total: number
  deposit: number
  deposit_percent: number
  fast_hours: number
  transfer_hours: number
  pool: PoolId
}

// local-v1 is published as a static contract. A new catalog policy needs its
// own published terms before guests can accept new quotes against it.
function matchesPublishedTerms(price: Price) {
  return price.deposit_percent === 30 && price.fast_hours === 2 && price.transfer_hours === 24
}

function assertPublishedTerms(price: Price, terms: string | undefined) {
  requireThat(
    terms === 'local-v1' && matchesPublishedTerms(price),
    'TERMS',
    'Warunki rezerwacji uległy zmianie. Skontaktuj się z recepcją.',
  )
}

async function catalog(db: PoolClient, { from, to }: Stay, pool?: PoolId) {
  const { rows } = await db.query<Price>(
    `SELECT id AS pool,name,capacity,nightly,deposit_percent,fast_hours,transfer_hours,
    nightly * ($2::date - $1::date) AS total,
    round(nightly::numeric * ($2::date - $1::date) * deposit_percent / 100)::int AS deposit
    FROM room_types WHERE ($3::text IS NULL OR id=$3)
      AND nightly::bigint * ($2::date - $1::date) <= 100000000
    ORDER BY nightly ${pool ? 'FOR SHARE' : ''}`,
    [from, to, pool],
  )
  return rows
}

async function quote(db: PoolClient, stay: Stay, pool: PoolId, total?: number) {
  const [price] = await catalog(db, stay, pool)
  requireThat(price, 'PRICE', 'Wycena pobytu wymaga kontaktu z recepcją.', 400)
  requireThat(stay.guests <= price.capacity, 'POOL', 'Sprawdź pojemność opcji noclegowej.', 400)
  requireThat(
    total === undefined || total === price.total,
    'PRICE',
    'Cena uległa zmianie. Sprawdź ofertę ponownie.',
  )
  return price
}

export async function expireStays(db: PoolClient, ctx: Context) {
  const result = await db.query(
    `UPDATE bookings SET status='expired'
    WHERE status='hold' AND expires_at <= $1`,
    [ctx.now],
  )
  return result.rowCount ?? 0
}

// Compare half-open intervals in the property's calendar. A provisional unit
// stays internal until reception accepts it or chooses a different one.
async function freeRooms(
  db: PoolClient,
  stay: Stay,
  ctx: Context,
  skipIds: string[] = [],
  protectConflicts = true,
  windows = 1,
) {
  const { rows } = await db.query<{ id: string; pool: PoolId; offset: number }>(
    `
    SELECT r.id,r.pool,shift.n AS "offset" FROM rooms r JOIN room_types t ON t.id=r.pool
    CROSS JOIN generate_series(0,$7::int-1) AS shift(n)
    WHERE t.capacity >= $1 AND (r.blocked_until IS NULL OR r.blocked_until <= greatest($2::timestamptz, ($3::date+shift.n)::timestamp AT TIME ZONE 'Europe/Warsaw'))
    AND NOT EXISTS (
      SELECT 1 FROM bookings b WHERE NOT (b.id = ANY($5::text[]))
        AND daterange(b.starts_on,b.ends_on,'[)') && daterange($3::date+shift.n,$4::date+shift.n,'[)')
        AND ((b.inventory_id=r.id AND (b.status IN ('confirmed','checked_in')
          OR (b.status='hold' AND b.expires_at > $2))) OR ($6 AND b.status='conflict' AND b.pool=r.pool))
    ) ORDER BY r.status='ready' DESC,r.id`,
    [stay.guests, ctx.now, stay.from, stay.to, skipIds, protectConflicts, windows],
  )
  return rows
}

export const calendar: Action<'calendar'> = async (db, { from }, ctx) => {
  requireThat(from >= localDay(ctx.now), 'DATES', 'Wybierz dzień od dziś.', 400)
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(from + 'T00:00:00Z')
    date.setUTCDate(date.getUTCDate() + index)
    return {
      day: date.toISOString().slice(0, 10),
      studio: 0,
      apartament: 0,
      double: 0,
      standard: 0,
      garden: 0,
      deluxe: 0,
      cabin: 0,
      chalet: 0,
    }
  })
  const free = await freeRooms(db, { from, to: days[1].day, guests: 1 }, ctx, [], true, days.length)
  for (const room of free) days[room.offset][room.pool]++
  return { days }
}

async function availableRoom(db: PoolClient, stay: Stay, pool: PoolId, ctx: Context, skipIds?: string[]) {
  return (await freeRooms(db, stay, ctx, skipIds)).find((r) => r.pool === pool)?.id
}

export const availability: Action<'availability'> = async (db, input, ctx) => {
  checkDates(input.from, input.to, ctx)
  const free = await freeRooms(db, input, ctx)
  const offers = (await catalog(db, input))
    .filter((p) => p.capacity >= input.guests && matchesPublishedTerms(p))
    .map(({ pool, name, capacity, nightly, total, deposit }) => ({
      pool,
      name,
      capacity,
      nightly,
      total,
      deposit,
      available: free.some((r) => r.pool === pool),
    }))
  return { offers, sameDay: input.from === localDay(ctx.now) }
}

export const reserve: Action<'reserve'> = async (db, input, ctx) => {
  const { from, to, guests, pool, name, email, phone, arrivalTime, method, total, terms } = input
  checkDates(from, to, ctx)
  const phoneBooking = method === 'phone'
  requireThat(
    phoneBooking || (terms && email && total),
    'CHECKOUT',
    'Potwierdź kwotę, warunki i e-mail.',
    400,
  )
  requireThat(
    method !== 'transfer' || localDay(ctx.now) !== from,
    'SAME_DAY',
    'Na dziś dostępna jest szybka płatność.',
    400,
  )
  await lockInventory(db)
  await expireStays(db, ctx)
  const price = await quote(db, input, pool, total)
  if (!phoneBooking) assertPublishedTerms(price, terms)
  const room = await availableRoom(db, input, pool, ctx)
  requireThat(room, 'UNAVAILABLE', 'Brak wolnego noclegu w tym terminie.')
  const holdHours = method === 'fast' ? price.fast_hours : price.transfer_hours
  const expires = phoneBooking ? null : new Date(ctx.now.getTime() + holdHours * hour)
  const { rows } = await db.query(
    `INSERT INTO bookings
    (source,pool,guest_name,email,phone,arrival_time,guests,starts_on,ends_on,status,method,
    terms,total,deposit,created_at,expires_at,inventory_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
    [
      phoneBooking ? 'phone' : 'web',
      pool,
      name,
      email,
      phone,
      arrivalTime,
      guests,
      from,
      to,
      phoneBooking ? 'confirmed' : 'hold',
      method,
      terms ?? 'local-v1',
      price.total,
      phoneBooking ? 0 : price.deposit,
      ctx.now,
      expires,
      room,
    ],
  )
  const id = rows[0].id
  await recordTerms(db, id, ctx)
  if (phoneBooking) await postStay(db, id, ctx)
  return getBooking(db, id, ctx)
}

async function confirmDeposit(
  db: PoolClient,
  b: Booking,
  input: CoreInputs['payment'],
  ctx: Context,
  paidAt: Date,
) {
  requireThat(
    b.method === input.method && b.deposit === input.amount && b.pool !== 'spa',
    'DEPOSIT',
    'Sprawdź metodę i dokładną kwotę zaliczki.',
    400,
  )
  const timely = paidAt.getTime() < Date.parse(b.expiresAt!)
  const lateTransferAccepted = input.method === 'transfer' && input.restore === true
  const { rows } = await db.query('SELECT inventory_id,created_at FROM bookings WHERE id=$1', [b.id])
  requireThat(paidAt >= rows[0].created_at, 'TIME', 'Wpłata poprzedza utworzenie rezerwacji.', 400)
  const free = await freeRooms(db, b, ctx, [b.id], b.status !== 'hold')
  const room =
    (timely || lateTransferAccepted) && b.from >= localDay(ctx.now)
      ? (free.find((r) => r.id === rows[0].inventory_id)?.id ?? free.find((r) => r.pool === b.pool)?.id)
      : undefined
  const status = room ? 'confirmed' : 'exception'
  await db.query('UPDATE bookings SET status=$2, inventory_id=$3 WHERE id=$1', [b.id, status, room])
  if (room) await postStay(db, b.id, ctx)
  await recordTerms(db, b.id, ctx)
}

export const payment: Action<'payment'> = async (db, input, ctx) => {
  const { id, amount, method, paidAt } = input
  await lockInventory(db)
  await expireStays(db, ctx)
  const b = await getBooking(db, id, ctx, true)
  const payer = input.payer ?? b.name
  const reference = 'payment:' + input.reference
  if (replay(b, reference, 'payment', amount, method, payer)) return b
  const paid = paidAt ? new Date(paidAt) : ctx.now
  requireThat(paid <= ctx.now, 'FUTURE', 'Wpłata nie może pochodzić z przyszłości.', 400)
  requireThat(!b.closed, 'CLOSED', 'Rachunek jest zamknięty.')
  const deposit = b.status === 'hold' || b.status === 'expired'
  if (deposit) {
    await confirmDeposit(db, b, input, ctx, paid)
  } else {
    requireThat(
      method !== 'fast' && ['confirmed', 'checked_in', 'checked_out'].includes(b.status),
      'PAYMENT',
      'Sprawdź status rezerwacji i metodę wpłaty.',
    )
    requireThat(amount <= b.balance, 'AMOUNT', 'Wpłata przekracza saldo.')
  }
  await append(
    db,
    id,
    {
      kind: 'payment',
      category: method,
      label: deposit ? 'Zaliczka' : 'Wpłata',
      amount,
      payer,
      reference,
      deposit,
    },
    { ...ctx, now: paid },
  )
  return getBooking(db, id, ctx)
}

export const cancel: Action<'cancel'> = async (db, { id }, ctx) => {
  await lockInventory(db)
  const b = await getBooking(db, id, ctx, true)
  if (b.status === 'cancelled') return b
  requireThat(
    b.source !== 'ota' && !b.closed && ['confirmed', 'hold'].includes(b.status),
    'CANCEL',
    'Tej rezerwacji nie można już anulować w ten sposób.',
  )
  if (b.pool === 'spa') {
    await db.query('UPDATE spa_visits SET cancelled=true WHERE booking_id=$1 AND entered_at IS NULL', [id])
  } else {
    requireThat(b.from >= localDay(ctx.now), 'PAST', 'Termin minął. Skontaktuj się z recepcją.')
    const retained = nights(localDay(ctx.now), b.from) < 7 ? Math.min(b.paid, b.deposit) : 0
    await replaceStay(db, b, retained, 'Anulowanie noclegu', ctx)
  }
  await db.query("UPDATE bookings SET status='cancelled' WHERE id=$1", [id])
  await recordTerms(db, id, ctx)
  return getBooking(db, id, ctx)
}

async function changeOffer(db: PoolClient, input: CoreInputs['reprice'], ctx: Context, lock: boolean) {
  checkDates(input.from, input.to, ctx)
  const b = await getBooking(db, input.id, ctx, lock)
  requireThat(
    b.pool !== 'spa' &&
      b.source !== 'ota' &&
      b.status === 'confirmed' &&
      !b.closed &&
      nights(localDay(ctx.now), b.from) >= 7,
    'CHANGE',
    'Zmianę terminu uzgodnij z recepcją.',
  )
  const stay = { ...input, guests: b.guests }
  const price = await quote(db, stay, b.pool)
  if (b.source === 'web') assertPublishedTerms(price, b.terms)
  const room = await availableRoom(db, stay, b.pool, ctx, [b.id])
  return { b, total: price.total, room }
}

export const reprice: Action<'reprice'> = async (db, input, ctx) => {
  const { total, room } = await changeOffer(db, input, ctx, false)
  return { total, available: Boolean(room) }
}

export const reschedule: Action<'reschedule'> = async (db, input, ctx) => {
  await lockInventory(db)
  await expireStays(db, ctx)
  const { b, total, room } = await changeOffer(db, input, ctx, true)
  requireThat(total === input.total, 'PRICE', 'Cena uległa zmianie. Sprawdź ofertę ponownie.')
  requireThat(room, 'UNAVAILABLE', 'Nowy termin jest zajęty. Poprzedni pozostaje aktualny.')
  await replaceStay(db, b, input.total, 'Zmiana terminu', ctx)
  await db.query(
    `UPDATE bookings SET inventory_id=$2,room_id=NULL,starts_on=$3,ends_on=$4,total=$5
    WHERE id=$1`,
    [b.id, room, input.from, input.to, input.total],
  )
  await recordTerms(db, b.id, ctx)
  return getBooking(db, b.id, ctx)
}

export const assignRoom: Action<'assignRoom'> = async (db, { id, roomId, swapId }, ctx) => {
  await lockInventory(db)
  await expireStays(db, ctx)
  const b = await getBooking(db, id, ctx, true)
  requireThat(
    b.pool !== 'spa' && ['confirmed', 'checked_in', 'conflict'].includes(b.status),
    'STATUS',
    'Przydział jest niedostępny.',
  )
  const skip = swapId ? [id, swapId] : [id]
  // An unmatched OTA commitment suspends *new* online sales in its pool.
  // Existing commitments and reception's explicit resolution keep priority.
  const free = await freeRooms(db, b, ctx, skip, false)
  requireThat(
    free.some((r) => r.id === roomId),
    'UNAVAILABLE',
    'Jednostka jest zajęta, wyłączona lub za mała.',
  )
  if (swapId) {
    const other = await getBooking(db, swapId, ctx, true)
    requireThat(
      b.roomId &&
        id !== swapId &&
        other.roomId === roomId &&
        ['confirmed', 'checked_in'].includes(other.status) &&
        (await freeRooms(db, other, ctx, skip, false)).some((r) => r.id === b.roomId),
      'SWAP',
      'Oba przydziały muszą być dostępne.',
    )
    await db.query('SET CONSTRAINTS unique_occupancy, one_active_party_per_room DEFERRED')
    await db.query('UPDATE bookings SET inventory_id=$2,room_id=$2 WHERE id=$1', [swapId, b.roomId])
  }
  await db.query(
    `UPDATE bookings SET inventory_id=$2,room_id=$2,
    status=CASE WHEN status='conflict' THEN 'confirmed' ELSE status END WHERE id=$1`,
    [id, roomId],
  )
  if (swapId) await db.query('SET CONSTRAINTS unique_occupancy, one_active_party_per_room IMMEDIATE')
  if (b.status === 'conflict') {
    await postStay(db, id, ctx)
    await recordTerms(db, id, ctx)
  }
  return getBooking(db, id, ctx)
}

export const checkIn: Action<'checkIn'> = async (db, { id, roomId, override }, ctx) => {
  await lockInventory(db)
  const b = await getBooking(db, id, ctx, true)
  if (b.status === 'checked_in' && b.pool !== 'spa') return b
  requireThat(
    b.status === 'confirmed' && b.pool !== 'spa',
    'STATUS',
    'Zameldowanie wymaga potwierdzonego noclegu.',
  )
  requireThat(
    b.from <= localDay(ctx.now) && b.to > localDay(ctx.now),
    'ARRIVAL',
    'Dziś jest poza terminem pobytu.',
  )
  const { rows } = await db.query('SELECT inventory_id FROM bookings WHERE id=$1', [id])
  const selected = roomId ?? b.roomId ?? rows[0].inventory_id
  const occupied = await db.query("SELECT 1 FROM bookings WHERE room_id=$1 AND status='checked_in'", [
    selected,
  ])
  requireThat(!occupied.rowCount, 'OCCUPIED', 'Najpierw wymelduj poprzednich gości.')
  await assignRoom(db, { id, roomId: selected }, ctx)
  const room = (await rooms(db)).find((r) => r.id === selected)
  requireThat(
    room?.status === 'ready' || override,
    'DIRTY',
    'Jednostka wymaga sprzątania. Potwierdź wyjątek.',
  )
  await db.query("UPDATE bookings SET status='checked_in' WHERE id=$1", [id])
  return getBooking(db, id, ctx)
}

export const checkOut: Action<'checkOut'> = async (db, { id, override }, ctx) => {
  await lockInventory(db)
  const b = await getBooking(db, id, ctx, true)
  if (b.status === 'checked_out' && b.pool !== 'spa') return b
  requireThat(b.status === 'checked_in' && b.pool !== 'spa', 'STATUS', 'Gość nie jest zameldowany.')
  requireThat(
    b.balance === 0 || override,
    'BALANCE',
    'Rachunek wymaga rozliczenia. Potwierdź wymeldowanie z otwartym saldem.',
  )
  await db.query("UPDATE bookings SET status='checked_out' WHERE id=$1", [id])
  await db.query("UPDATE rooms SET status='dirty' WHERE id=$1", [b.roomId])
  return getBooking(db, id, ctx)
}

export const roomStatus: Action<'roomStatus'> = async (db, { roomId, status, blockedUntil }, ctx) => {
  requireThat(status || blockedUntil !== undefined, 'STATUS', 'Podaj stan jednostki.', 400)
  requireThat(
    !blockedUntil || Date.parse(blockedUntil) > ctx.now.getTime(),
    'BLOCK',
    'Podaj przyszłą datę blokady.',
    400,
  )
  await lockInventory(db)
  await db.query(
    `UPDATE rooms SET status=coalesce($2,status),
    blocked_until=CASE WHEN $3 THEN $4 ELSE blocked_until END WHERE id=$1`,
    [roomId, status, blockedUntil !== undefined, blockedUntil],
  )
  const result = (await rooms(db)).find((r) => r.id === roomId)
  requireThat(result, 'MISSING', 'Nie znaleziono jednostki.', 404)
  return result
}

export const manualUpdate: Action<'manualUpdate'> = async (db, input, ctx) => {
  checkDates(input.from, input.to, ctx)
  const { rows } = await db.query(
    `INSERT INTO channel_updates(pool,starts_on,ends_on,nightly,available,actor,at)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [input.pool, input.from, input.to, input.nightly, input.available, ctx.actor, ctx.now],
  )
  return { ...input, id: rows[0].id, actor: ctx.actor, at: ctx.now.toISOString() }
}

export const ota: Action<'ota'> = async (db, input, ctx) => {
  const { action, externalRef, revision } = input
  await lockInventory(db)
  await expireStays(db, ctx)
  const { rows } = await db.query('SELECT id,revision FROM bookings WHERE external_ref=$1 FOR UPDATE', [
    externalRef,
  ])
  const prev = rows[0]
  const prior = prev && (await getBooking(db, prev.id, ctx))
  if (
    prior &&
    (action === 'create' || prior.status === 'cancelled' || (revision && revision <= prev.revision))
  )
    return prior
  requireThat(prior || action === 'create', 'OTA_MISSING', 'Najpierw zaimportuj rezerwację Booking.', 404)
  requireThat(
    !prior || (!prior.closed && ['confirmed', 'conflict'].includes(prior.status)),
    'OTA_ACTIVE',
    'Trwający pobyt wymaga uzgodnienia z recepcją.',
  )
  if (action === 'cancel') {
    await replaceStay(db, prior, 0, 'Anulowanie Booking', ctx)
    await db.query("UPDATE bookings SET status='cancelled', revision=$2 WHERE id=$1", [
      prior.id,
      revision ?? prev.revision + 1,
    ])
    await recordTerms(db, prior.id, ctx)
    return getBooking(db, prior.id, ctx)
  }
  const pool = input.pool ?? prior?.pool
  const name = input.name ?? prior?.name
  const from = input.from ?? prior?.from
  const to = input.to ?? prior?.to
  const guests = input.guests ?? prior?.guests
  requireThat(pool && name && from && to && guests, 'OTA_DATA', 'Uzupełnij dane rezerwacji Booking.', 400)
  checkDates(from, to, ctx)
  const stay = { from, to, guests }
  const price = await quote(db, stay, pool)
  const total = input.total ?? price.total
  const room = await availableRoom(db, stay, pool, ctx, prior ? [prior.id] : [])
  const status = room ? 'confirmed' : 'conflict'
  const values = [
    pool,
    name,
    from,
    to,
    guests,
    total,
    room,
    status,
    revision ?? (prev?.revision ?? 0) + 1,
    externalRef,
  ]
  let id = prior?.id
  if (prior) {
    if (
      prior.from === from &&
      prior.to === to &&
      prior.pool === pool &&
      prior.name === name &&
      prior.guests === guests &&
      prior.total === total &&
      prior.status === status &&
      !revision
    )
      return prior
    await replaceStay(db, prior, 0, 'Aktualizacja Booking', ctx)
    await db.query(
      `UPDATE bookings SET pool=$1,guest_name=$2,starts_on=$3,ends_on=$4,guests=$5,total=$6,
      inventory_id=$7,status=$8,revision=$9,room_id=NULL WHERE external_ref=$10`,
      values,
    )
  } else {
    const result = await db.query(
      `INSERT INTO bookings (pool,guest_name,starts_on,ends_on,guests,total,
      inventory_id,status,revision,external_ref,source,method,terms,deposit,created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'ota','ota','ota-local-v1',0,$11) RETURNING id`,
      [...values, ctx.now],
    )
    id = result.rows[0].id
  }
  if (room) await postStay(db, id, ctx)
  await recordTerms(db, id, ctx)
  return getBooking(db, id, ctx)
}
