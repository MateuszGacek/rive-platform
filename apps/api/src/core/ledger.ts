import type { PoolClient } from 'pg'
import type { Booking, CoreInputs, Entry, Report } from '@rive/shared/core'
import { type Action, type Context, ensureOpen, paymentKinds, requireThat } from './common.js'

const fields = `id, booking_id AS "bookingId",kind,category,label,amount,payer,reference,
  original_id AS "originalId",reason,at,actor,deposit`

async function listEntries(db: PoolClient, id?: string, from?: string, to?: string): Promise<Entry[]> {
  const { rows } = await db.query(
    `SELECT ${fields} FROM folio_entries
    WHERE ($1::text IS NULL OR booking_id=$1)
    AND ($2::date IS NULL OR at >= ($2::date::timestamp AT TIME ZONE 'Europe/Warsaw'))
    AND ($3::date IS NULL OR at < ($3::date::timestamp AT TIME ZONE 'Europe/Warsaw'))
    ORDER BY seq`,
    [id, from, to],
  )
  return rows.map((row) => ({ ...row, at: row.at.toISOString() }))
}

function totals(entries: Entry[]): Report {
  const byCategory: Record<string, number> = Object.create(null)
  const byMethod: Record<string, number> = Object.create(null)
  let sales = 0,
    paid = 0,
    deposits = 0,
    corrections = 0,
    refunds = 0
  for (const e of entries) {
    if (e.kind === 'allocation') continue
    if (paymentKinds.has(e.kind)) {
      const flow = e.kind === 'payment' ? e.amount : -e.amount
      paid += flow
      byMethod[e.category] = (byMethod[e.category] ?? 0) + flow
      if (e.deposit) deposits += e.amount
      if (e.kind === 'refund') refunds += e.amount
    } else {
      const value = e.kind === 'charge' ? e.amount : -e.amount
      sales += value
      byCategory[e.category] = (byCategory[e.category] ?? 0) + value
      if (e.kind === 'correction') corrections += e.amount
    }
  }
  return { entries, byCategory, byMethod, sales, paid, deposits, corrections, refunds, balance: sales - paid }
}

export const report: Action<'report'> = async (db, { from, to }) => {
  requireThat(!from || !to || from < to, 'DATES', 'Sprawdź zakres raportu.', 400)
  return totals(await listEntries(db, undefined, from, to))
}

// Latest split supersedes older splits. The historical payer and the original
// transaction remain unchanged. Reductions first diminish the unassigned part.
function split(entries: Entry[]) {
  const balances: Record<string, number> = Object.create(null)
  const allocations = new Map<string, Entry>()
  const reductions = new Map<string, number>()
  for (const e of entries) {
    if (e.kind === 'allocation') allocations.set(e.originalId!, e)
    if (e.kind === 'correction' || e.kind === 'refund') {
      reductions.set(e.originalId!, (reductions.get(e.originalId!) ?? 0) + e.amount)
    }
  }
  for (const e of entries) {
    if (e.originalId) continue
    const sign = e.kind === 'payment' ? -1 : 1
    const remaining = e.amount - (reductions.get(e.id) ?? 0)
    const allocation = allocations.get(e.id)
    const moved = Math.min(remaining, allocation?.amount ?? 0)
    balances[e.payer] = (balances[e.payer] ?? 0) + sign * (remaining - moved)
    if (allocation) balances[allocation.payer] = (balances[allocation.payer] ?? 0) + sign * moved
  }
  return balances
}

export async function listBookings(
  db: PoolClient,
  ctx: Context,
  id?: string,
  lock = false,
): Promise<Booking[]> {
  const { rows } = await db.query(
    `SELECT id,source,pool,guest_name AS name,email,phone,
    arrival_time AS "arrivalTime",guests,starts_on::text AS "from",ends_on::text AS "to",
    CASE WHEN status='hold' AND expires_at <= $2 THEN 'expired' ELSE status END AS status,
    method,terms,total,deposit,expires_at AS "expiresAt",room_id AS "roomId",
    external_ref AS "externalRef",closed FROM bookings
    WHERE $1::text IS NULL OR id=$1 ORDER BY starts_on DESC,created_at DESC,id
    ${lock ? 'FOR UPDATE' : ''}`,
    [id, ctx.now],
  )
  const entries = new Map<string, Entry[]>()
  for (const entry of await listEntries(db, id)) {
    const group = entries.get(entry.bookingId) ?? []
    group.push(entry)
    entries.set(entry.bookingId, group)
  }
  return rows.map((row) => {
    const items = entries.get(row.id) ?? []
    const { sales, paid, balance } = totals(items)
    return {
      ...row,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      entries: items,
      sales,
      paid,
      balance,
      balances: split(items),
    }
  })
}

export async function getBooking(db: PoolClient, id: string, ctx: Context, lock = false) {
  const [record] = await listBookings(db, ctx, id, lock)
  requireThat(record, 'MISSING', 'Nie znaleziono rezerwacji.', 404)
  return record
}

export const booking: Action<'booking'> = (db, { id }, ctx) => getBooking(db, id, ctx)

type Posting = Pick<Entry, 'kind' | 'category' | 'label' | 'amount' | 'payer'> &
  Partial<Pick<Entry, 'reference' | 'originalId' | 'reason' | 'deposit'>>

export async function append(db: PoolClient, id: string, item: Posting, ctx: Context) {
  const result = await db.query(
    `INSERT INTO folio_entries
    (booking_id,kind,category,label,amount,payer,reference,original_id,reason,at,actor,deposit)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT(reference) DO NOTHING RETURNING id`,
    [
      id,
      item.kind,
      item.category,
      item.label,
      item.amount,
      item.payer,
      item.reference,
      item.originalId,
      item.reason,
      ctx.now,
      ctx.actor,
      item.deposit ?? false,
    ],
  )
  requireThat(result.rowCount, 'REFERENCE_CONFLICT', 'Ta referencja została już wykorzystana.')
}

export function replay(
  b: Booking,
  ref: string,
  kind: Entry['kind'],
  amount: number,
  category: string,
  payer?: string,
) {
  const prior = b.entries.find((e) => e.reference === ref)
  if (!prior) return false
  requireThat(
    prior.kind === kind &&
      prior.amount === amount &&
      prior.category === category &&
      (!payer || prior.payer === payer),
    'REFERENCE_CONFLICT',
    'Ta referencja dotyczy innej operacji.',
  )
  return true
}

export async function postStay(db: PoolClient, id: string, ctx: Context) {
  const b = await getBooking(db, id, ctx)
  await append(
    db,
    id,
    { kind: 'charge', category: 'stay', label: 'Nocleg', amount: b.total, payer: b.name },
    ctx,
  )
}

export const charge: Action<'charge'> = (db, input, ctx) => postSale(db, input, ctx)

export async function postSale(
  db: PoolClient,
  input: CoreInputs['charge'],
  ctx: Context,
  product?: Pick<CoreInputs['sellProduct'], 'productId' | 'version' | 'quantity'>,
) {
  const { id, label, amount, category, paid } = input
  const b = await getBooking(db, id, ctx, true)
  const reference = 'sale:' + input.reference
  const payer = input.payer ?? b.name
  if (replay(b, reference, 'charge', amount, category, payer)) {
    const original = b.entries.find((e) => e.reference === reference)
    const payment = b.entries.find((e) => e.reference === 'pos:' + input.reference)
    const origin = await db.query('SELECT 1 FROM product_sales WHERE reference=$1', [reference])
    requireThat(
      original?.label === label &&
        payment?.category === paid &&
        Boolean(origin.rowCount) === Boolean(product),
      'REFERENCE_CONFLICT',
      'Inne dane tej samej sprzedaży.',
    )
    return b
  }
  await ensureOpen(db, id)
  await append(db, id, { kind: 'charge', category, label, amount, payer, reference }, ctx)
  if (product) {
    await db.query('INSERT INTO product_sales(reference,product_id,version,quantity) VALUES ($1,$2,$3,$4)', [
      reference,
      product.productId,
      product.version,
      product.quantity,
    ])
  }
  if (paid) {
    requireThat(category === 'pos', 'METHOD', 'Zapłata przy zamówieniu dotyczy gastronomii.', 400)
    await append(
      db,
      id,
      {
        kind: 'payment',
        category: paid,
        label: 'Zapłata w gastronomii',
        amount,
        payer,
        reference: 'pos:' + input.reference,
      },
      ctx,
    )
  }
  return getBooking(db, id, ctx)
}

function remaining(b: Booking, original: Entry) {
  return (
    original.amount -
    b.entries
      .filter((e) => e.originalId === original.id && e.kind !== 'allocation')
      .reduce((sum, e) => sum + e.amount, 0)
  )
}

export const allocate: Action<'allocate'> = async (db, input, ctx) => {
  const { id, originalId, amount, payer } = input
  await ensureOpen(db, id)
  const b = await getBooking(db, id, ctx)
  const original = b.entries.find((e) => e.id === originalId && !e.originalId)
  requireThat(original && amount <= remaining(b, original), 'ALLOCATION', 'Sprawdź kwotę podziału i źródło.')
  await append(
    db,
    id,
    { kind: 'allocation', category: original.category, label: original.label, amount, payer, originalId },
    ctx,
  )
  return getBooking(db, id, ctx)
}

export const correct: Action<'correct'> = async (db, input, ctx) => {
  const { id, originalId, amount, reason } = input
  const b = await getBooking(db, id, ctx, true)
  const original = b.entries.find((e) => e.id === originalId && !e.originalId)
  requireThat(original, 'ORIGINAL', 'Wybierz pierwotną pozycję tego rachunku.', 400)
  requireThat(
    original.category !== 'voucher',
    'VOUCHER',
    'Zwrot na voucher wymaga osobnego uzgodnienia z recepcją.',
  )
  const reference = 'adjustment:' + input.reference
  const kind = original.kind === 'payment' ? 'refund' : 'correction'
  if (replay(b, reference, kind, amount, original.category)) {
    const prior = b.entries.find((e) => e.reference === reference)
    requireThat(
      prior?.originalId === originalId && prior.reason === reason,
      'REFERENCE_CONFLICT',
      'Inne dane korekty.',
    )
    return b
  }
  requireThat(amount <= remaining(b, original), 'EXCESS', 'Kwota przekracza pozostałą część pozycji.')
  await append(
    db,
    id,
    {
      kind,
      category: original.category,
      label: original.label,
      payer: original.payer,
      amount,
      originalId,
      reference,
      reason,
    },
    ctx,
  )
  if (b.closed) await db.query('UPDATE bookings SET closed=false WHERE id=$1', [id])
  return getBooking(db, id, ctx)
}

export async function replaceStay(db: PoolClient, b: Booking, total: number, reason: string, ctx: Context) {
  for (const original of b.entries.filter((e) => e.kind === 'charge' && e.category === 'stay')) {
    const amount = remaining(b, original)
    if (amount > 0)
      await append(
        db,
        b.id,
        {
          kind: 'correction',
          category: 'stay',
          label: original.label,
          amount,
          payer: original.payer,
          originalId: original.id,
          reason,
        },
        ctx,
      )
  }
  if (total > 0)
    await append(
      db,
      b.id,
      { kind: 'charge', category: 'stay', label: reason, amount: total, payer: b.name },
      ctx,
    )
}

export const closeFolio: Action<'closeFolio'> = async (db, { id }, ctx) => {
  const b = await getBooking(db, id, ctx, true)
  if (b.closed) return b
  requireThat(
    ['confirmed', 'checked_in', 'checked_out', 'cancelled', 'exception'].includes(b.status),
    'INACTIVE',
    'Ten rachunek nie jest aktywny.',
  )
  requireThat(
    b.balance === 0 && Object.values(b.balances).every((value) => value === 0),
    'BALANCE',
    'Rozlicz dopłaty i nadpłaty wszystkich uczestników przed zamknięciem.',
  )
  requireThat(
    b.pool !== 'spa' || b.status === 'checked_out' || b.status === 'cancelled',
    'ACTIVE_VISIT',
    'Zakończ wizyty przed zamknięciem rachunku.',
  )
  await db.query('UPDATE bookings SET closed=true WHERE id=$1', [id])
  return getBooking(db, id, ctx)
}
