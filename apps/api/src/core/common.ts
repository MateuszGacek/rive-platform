import type { PoolClient } from 'pg'
import type { CoreInputs, CoreOutputs, Room } from '@rive/shared/core'

export interface Context {
  now: Date
  actor: string
}

export type Action<K extends keyof CoreInputs> = (
  db: PoolClient,
  input: CoreInputs[K],
  ctx: Context,
) => Promise<CoreOutputs[K]>

export class CoreError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export function requireThat(
  condition: unknown,
  code: string,
  message: string,
  status = 409,
): asserts condition {
  if (!condition) throw new CoreError(status, code, message)
}

export const minute = 60_000
export const hour = 60 * minute
export const localDay = (at: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(at)
export const nights = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000

export function checkDates(from: string, to: string, ctx: Context) {
  requireThat(
    from >= localDay(ctx.now) && nights(from, to) > 0,
    'DATES',
    'Sprawdź daty przyjazdu i wyjazdu.',
    400,
  )
}

// Single-property inventory. All competing transitions acquire this lock before
// reading availability. The exclusion constraint also protects direct writes.
export async function lockInventory(db: PoolClient) {
  await db.query('SELECT pg_advisory_xact_lock(58693,1)')
}

export async function recordTerms(db: PoolClient, id: string, ctx: Context) {
  await db.query(
    `INSERT INTO booking_terms
    (booking_id,recorded_at,actor,status,from_date,to_date,pool,guests,total,deposit,terms)
    SELECT id,$2,$3,status,starts_on,ends_on,pool,guests,total,deposit,terms
    FROM bookings WHERE id=$1`,
    [id, ctx.now, ctx.actor],
  )
}

export async function rooms(db: PoolClient): Promise<Room[]> {
  const result = await db.query(`SELECT r.id,r.pool,r.status,r.blocked_until AS "blockedUntil",
    (SELECT min(starts_on)::text FROM bookings b WHERE b.inventory_id=r.id AND b.status='confirmed') AS "nextArrival"
    FROM rooms r ORDER BY "nextArrival" NULLS LAST,r.id`)
  return result.rows.map((row) => ({ ...row, blockedUntil: row.blockedUntil?.toISOString() ?? null }))
}

export async function ensureOpen(db: PoolClient, id: string) {
  const { rows } = await db.query('SELECT closed,status,guest_name FROM bookings WHERE id=$1 FOR UPDATE', [
    id,
  ])
  const row = rows[0]
  requireThat(row, 'MISSING', 'Nie znaleziono rachunku.', 404)
  requireThat(!row.closed, 'CLOSED', 'Rachunek jest już zamknięty.')
  requireThat(
    ['confirmed', 'checked_in', 'checked_out'].includes(row.status),
    'NOT_ACTIVE',
    'Rachunek wymaga potwierdzonej rezerwacji.',
  )
  return row.guest_name as string
}

export const paymentKinds = new Set(['payment', 'refund'])
