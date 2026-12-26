import type { PoolClient } from 'pg'
import type { Visit } from '@rive/shared/core'
import {
  type Action,
  type Context,
  hour,
  localDay,
  lockInventory,
  minute,
  recordTerms,
  requireThat,
} from './common.js'
import { append, getBooking } from './ledger.js'

interface Tariff {
  opens: string
  closes: string
  start: Date
  end: Date
  minute_rate: number
  package_price: number
  capacity: number
}
async function tariff(db: PoolClient, day: string) {
  const { rows } = await db.query<Tariff>(
    `SELECT to_char(opens,'HH24:MI') AS opens,to_char(closes,'HH24:MI') AS closes,
    ($1::date + opens) AT TIME ZONE 'Europe/Warsaw' AS start, ($1::date + closes) AT TIME ZONE 'Europe/Warsaw' AS end,
    minute_rate,package_price,capacity FROM spa_tariff`,
    [day],
  )
  requireThat(rows[0], 'TARIFF', 'Nie udało się sprawdzić dostępności.', 503)
  return rows[0]
}

type Window = { start: number; end: number; places: number }

// Sweep distinct boundaries, including changes inside the requested interval.
// Adjacent bookings [a,b),[b,c) never compete for the same place.
function coverage(windows: Window[], start: number, end: number) {
  if (end <= start) return { peak: 0, segments: [] }
  const changes = new Map<number, number>([
    [start, 0],
    [end, 0],
  ])
  for (const w of windows) {
    const a = Math.max(start, w.start),
      b = Math.min(end, w.end)
    if (b <= a) continue
    changes.set(a, (changes.get(a) ?? 0) + w.places)
    changes.set(b, (changes.get(b) ?? 0) - w.places)
  }
  let peak = 0,
    current = 0
  let previous = start
  const segments: Window[] = []
  for (const [at, change] of [...changes].sort((a, b) => a[0] - b[0])) {
    if (at > previous) {
      segments.push({ start: previous, end: at, places: current })
      peak = Math.max(peak, current)
    }
    previous = at
    current += change
  }
  return { peak, segments }
}

export async function listVisits(db: PoolClient, ctx: Context): Promise<Visit[]> {
  const { rows } =
    await db.query(`SELECT v.id,booking_id AS "bookingId",name,starts_at,ends_at,entered_at,exited_at,paused_at,
    (SELECT e.booking_id FROM folio_entries e WHERE e.reference='visit:'||v.id) AS "chargeBookingId",
    package,override,cancelled,
    bool_or(entered_at IS NOT NULL) OVER (PARTITION BY booking_id) AS any_arrived
    FROM spa_visits v ORDER BY starts_at,name,id`)
  return rows.map((v) => {
    const missing = !v.entered_at && !v.cancelled
    const start = v.starts_at.getTime()
    const planned = v.ends_at.getTime()
    const late = missing && !v.any_arrived && ctx.now.getTime() >= start + hour
    const cancelled =
      v.cancelled || (missing && ctx.now.getTime() >= (v.any_arrived ? planned : start + 75 * minute))
    return {
      id: v.id,
      bookingId: v.bookingId,
      chargeBookingId: v.chargeBookingId,
      name: v.name,
      startsAt: v.starts_at.toISOString(),
      endsAt: v.ends_at.toISOString(),
      enteredAt: v.entered_at?.toISOString() ?? null,
      exitedAt: v.exited_at?.toISOString() ?? null,
      pausedAt: v.paused_at?.toISOString() ?? null,
      package: v.package,
      override: v.override,
      cancelled,
      late: late && !cancelled,
      overrun: Boolean(v.entered_at && !v.exited_at && !v.paused_at && planned <= ctx.now.getTime()),
    }
  })
}

function occupied(visits: Visit[], now: number, until: number) {
  const windows: Window[] = []
  for (const visit of visits) {
    if (visit.cancelled || visit.exitedAt) continue
    const start = Date.parse(visit.enteredAt ?? visit.startsAt)
    let end = Date.parse(visit.endsAt)
    if (visit.late) end = Math.max(end, start + 75 * minute)
    if (visit.overrun) {
      const blocks = Math.floor((now - end) / (30 * minute)) + 1
      end = Math.min(until, end + blocks * 30 * minute)
    }
    windows.push({ start, end, places: 1 })
  }
  return windows
}

async function limits(db: PoolClient, from: Date, to: Date): Promise<Window[]> {
  const { rows } = await db.query(
    'SELECT starts_at,ends_at,places FROM spa_limits WHERE starts_at < $1 AND ends_at > $2',
    [to, from],
  )
  return rows.map((row) => ({
    start: row.starts_at.getTime(),
    end: row.ends_at.getTime(),
    places: row.places,
  }))
}

async function currentWindows(db: PoolClient, ctx: Context, t: Tariff, except?: string) {
  const visits = (await listVisits(db, ctx)).filter((v) => v.id !== except)
  return [...occupied(visits, ctx.now.getTime(), t.end.getTime()), ...(await limits(db, t.start, t.end))]
}

export const spaAvailability: Action<'spaAvailability'> = async (db, { day }, ctx) => {
  const t = await tariff(db, day)
  const windows = await currentWindows(db, ctx, t)
  const earliest = Math.max(t.start.getTime(), Math.ceil(ctx.now.getTime() / minute) * minute)
  const { segments } = coverage(windows, earliest, t.end.getTime())
  let free = 0
  const available =
    earliest < t.end.getTime() &&
    segments.some((segment) => {
      free = segment.places >= t.capacity ? 0 : free + segment.end - segment.start
      return free >= hour
    })
  return {
    day,
    opens: t.opens,
    closes: t.closes,
    available,
    minuteRate: t.minute_rate,
    packagePrice: t.package_price,
  }
}

async function capacity(
  db: PoolClient,
  t: Tariff,
  ctx: Context,
  start: number,
  end: number,
  guests: number,
  override?: boolean,
  except?: string,
) {
  const windows = await currentWindows(db, ctx, t, except)
  const { peak } = coverage(windows, start, end)
  requireThat(
    override || peak + guests <= t.capacity,
    'CAPACITY',
    'Brakuje miejsc: ' + (peak + guests - t.capacity) + '. Sprawdź potwierdzone wejścia i zatwierdź wyjątek.',
  )
}

interface Group {
  name: string
  phone?: string
  guests: number
  package?: boolean
  override?: boolean
}
async function openGroup(
  db: PoolClient,
  group: Group,
  t: Tariff,
  ctx: Context,
  start: number,
  end: number,
  walkIn: boolean,
) {
  requireThat(
    start >= t.start.getTime() && end <= t.end.getTime() && end > start,
    'OPENING',
    'Wybierz wejście mieszczące się w godzinach otwarcia.',
    400,
  )
  await capacity(db, t, ctx, start, end, group.guests, group.override)
  const day = localDay(new Date(start))
  const { rows } = await db.query(
    `INSERT INTO bookings
    (source,pool,guest_name,phone,guests,starts_on,ends_on,status,method,terms,total,deposit,created_at)
    VALUES ('spa','spa',$1,$2,$3,$4::date,$4::date+1,$5,'spa','local-v1',$6,0,$7) RETURNING id`,
    [
      group.name,
      group.phone,
      group.guests,
      day,
      walkIn ? 'checked_in' : 'confirmed',
      group.package ? group.guests * t.package_price : 0,
      ctx.now,
    ],
  )
  const id = rows[0].id
  await db.query(
    `INSERT INTO spa_visits
    (booking_id,name,starts_at,ends_at,entered_at,package,override,minute_rate,package_price)
    SELECT $1,CASE WHEN $2=1 THEN $3 ELSE $3 || ' · ' || n::text END,
      $4,$5,$6,$7,$8,$9,$10 FROM generate_series(1,$2::integer) n`,
    [
      id,
      group.guests,
      group.name,
      new Date(start),
      new Date(end),
      walkIn ? ctx.now : null,
      group.package ?? false,
      group.override ?? false,
      t.minute_rate,
      t.package_price,
    ],
  )
  await recordTerms(db, id, ctx)
  return getBooking(db, id, ctx)
}

export const spaReserve: Action<'spaReserve'> = async (db, input, ctx) => {
  const { day, time, minutes } = input
  requireThat(!input.package || minutes === 240, 'PACKAGE', 'Pakiet obejmuje pełne cztery godziny.', 400)
  await lockInventory(db)
  const t = await tariff(db, day)
  const { rows } = await db.query("SELECT ($1::date + $2::time) AT TIME ZONE 'Europe/Warsaw' AS start", [
    day,
    time,
  ])
  const start = rows[0].start.getTime()
  requireThat(
    start >= Math.floor(ctx.now.getTime() / minute) * minute,
    'PAST',
    'Wybierz przyszły termin.',
    400,
  )
  return openGroup(db, input, t, ctx, start, start + minutes * minute, false)
}

export const spaWalkIn: Action<'spaWalkIn'> = async (db, input, ctx) => {
  requireThat(input.name || input.phone, 'IDENTITY', 'Podaj nazwisko lub telefon.', 400)
  await lockInventory(db)
  const t = await tariff(db, localDay(ctx.now))
  const start = ctx.now.getTime()
  const end = input.package ? start + 4 * hour : Math.min(start + 3 * hour, t.end.getTime())
  return openGroup(db, { ...input, guests: 1, name: input.name ?? 'Gość dzienny' }, t, ctx, start, end, true)
}

export async function expireVisits(db: PoolClient, ctx: Context) {
  const result = await db.query(
    `UPDATE spa_visits v SET cancelled=true
    WHERE NOT cancelled AND entered_at IS NULL AND $1 >= CASE WHEN EXISTS
      (SELECT FROM spa_visits other WHERE other.booking_id=v.booking_id AND other.entered_at IS NOT NULL)
    THEN ends_at ELSE starts_at + interval '75 minutes' END RETURNING booking_id`,
    [ctx.now],
  )
  for (const id of new Set(result.rows.map((row) => row.booking_id))) {
    await finishGroup(db, id)
  }
  return result.rowCount ?? 0
}

async function finishGroup(db: PoolClient, id: string) {
  await db.query(
    `UPDATE bookings SET status=CASE WHEN EXISTS
    (SELECT FROM spa_visits WHERE booking_id=$1 AND exited_at IS NOT NULL) THEN 'checked_out' ELSE 'cancelled' END
    WHERE id=$1 AND NOT EXISTS (SELECT FROM spa_visits WHERE booking_id=$1 AND NOT cancelled AND exited_at IS NULL)`,
    [id],
  )
}

async function currentVisit(db: PoolClient, visitId: string, ctx: Context) {
  await lockInventory(db)
  await expireVisits(db, ctx)
  const { rows } = await db.query('SELECT * FROM spa_visits WHERE id=$1 FOR UPDATE', [visitId])
  requireThat(rows[0], 'MISSING', 'Nie znaleziono wizyty.', 404)
  const v = rows[0]
  const b = await getBooking(db, v.booking_id, ctx, true)
  requireThat(!b.closed, 'CLOSED', 'Rachunek jest zamknięty.')
  return v
}

export const spaEnter: Action<'spaEnter'> = async (db, { visitId, override }, ctx) => {
  const v = await currentVisit(db, visitId, ctx)
  requireThat(!v.cancelled && !v.entered_at, 'VISIT', 'Wizyta była już rozpoczęta lub anulowana.')
  const day = localDay(ctx.now)
  const t = await tariff(db, day)
  requireThat(
    localDay(v.starts_at) === day && ctx.now >= t.start && ctx.now < t.end,
    'OPENING',
    'Sprawdź dzień i godziny otwarcia.',
  )
  if (ctx.now < v.starts_at || ctx.now >= v.ends_at) {
    const end =
      ctx.now < v.starts_at
        ? v.starts_at.getTime()
        : Math.min(ctx.now.getTime() + 30 * minute, t.end.getTime())
    await capacity(db, t, ctx, ctx.now.getTime(), end, 1, override, visitId)
  }
  await db.query('UPDATE spa_visits SET entered_at=$2,override=override OR $3 WHERE id=$1', [
    visitId,
    ctx.now,
    override ?? false,
  ])
  await db.query("UPDATE bookings SET status='checked_in' WHERE id=$1", [v.booking_id])
  return getBooking(db, v.booking_id, ctx)
}

export const spaPause: Action<'spaPause'> = async (db, { visitId }, ctx) => {
  const v = await currentVisit(db, visitId, ctx)
  requireThat(v.entered_at && !v.exited_at && !v.paused_at, 'VISIT', 'Nie można wstrzymać tej wizyty.')
  await db.query('UPDATE spa_visits SET paused_at=$2 WHERE id=$1', [visitId, ctx.now])
  return getBooking(db, v.booking_id, ctx)
}

export const spaResume: Action<'spaResume'> = async (db, { visitId }, ctx) => {
  const v = await currentVisit(db, visitId, ctx)
  requireThat(v.paused_at && !v.exited_at, 'VISIT', 'Nie można wznowić tej wizyty.')
  const paused = ctx.now.getTime() - v.paused_at.getTime()
  const t = await tariff(db, localDay(ctx.now))
  requireThat(
    localDay(v.starts_at) === localDay(ctx.now) && ctx.now < t.end,
    'OPENING',
    'Zakończ wizytę po zamknięciu.',
  )
  if (ctx.now >= v.ends_at)
    await capacity(
      db,
      t,
      ctx,
      ctx.now.getTime(),
      Math.min(t.end.getTime(), ctx.now.getTime() + 30 * minute),
      1,
      false,
      visitId,
    )
  await db.query(
    'UPDATE spa_visits SET paused_at=NULL,paused_ms=paused_ms+$2,last_resumed_at=$3 WHERE id=$1',
    [visitId, paused, ctx.now],
  )
  return getBooking(db, v.booking_id, ctx)
}

export const spaExit: Action<'spaExit'> = async (db, { visitId, exitedAt, reason, targetId }, ctx) => {
  const v = await currentVisit(db, visitId, ctx)
  requireThat(v.entered_at && !v.exited_at, 'VISIT', 'Wizyta nie jest aktywna.')
  const end = exitedAt ? new Date(exitedAt) : ctx.now
  requireThat(!exitedAt || reason, 'REASON', 'Podaj powód korekty godziny wyjścia.', 400)
  requireThat(
    end <= ctx.now && end >= (v.last_resumed_at ?? v.entered_at),
    'TIME',
    'Sprawdź godzinę wyjścia.',
    400,
  )
  const billUntil = v.paused_at && v.paused_at < end ? v.paused_at : end
  const billed = Math.ceil((billUntil.getTime() - v.entered_at.getTime() - Number(v.paused_ms)) / minute)
  const amount = v.package
    ? v.package_price + Math.max(0, billed - 240) * v.minute_rate
    : billed * v.minute_rate
  const destination = await getBooking(db, targetId ?? v.booking_id, ctx, true)
  if (targetId) {
    requireThat(
      destination.pool !== 'spa' && destination.status === 'checked_in' && !destination.closed,
      'TARGET',
      'Wybierz otwarty rachunek zameldowanego gościa.',
    )
  }
  await db.query('UPDATE spa_visits SET exited_at=$2,exit_reason=$3,paused_at=NULL WHERE id=$1', [
    visitId,
    end,
    reason,
  ])
  if (amount > 0)
    await append(
      db,
      destination.id,
      {
        kind: 'charge',
        category: 'spa',
        label: (v.package ? 'Pakiet 4 h' : 'Day SPA') + ' · ' + billed + ' min · ' + v.name,
        amount,
        payer: destination.name,
        reference: 'visit:' + visitId,
        reason,
      },
      ctx,
    )
  await finishGroup(db, v.booking_id)
  return getBooking(db, v.booking_id, ctx)
}

export async function spaSummary(db: PoolClient, ctx: Context) {
  const t = await tariff(db, localDay(ctx.now))
  const visits = await listVisits(db, ctx)
  const occupancy = visits.filter((v) => v.enteredAt && !v.exitedAt && !v.pausedAt).length
  const alerts = new Set<string>()
  // Future capacity reductions from events must flag existing commitments
  // as soon as reception records the event, even before the date of the visit.
  const windows = occupied(visits, ctx.now.getTime(), t.end.getTime())
  const horizon = windows.reduce((latest, slot) => Math.max(latest, slot.end), t.end.getTime())
  windows.push(...(await limits(db, ctx.now, new Date(horizon))))
  const { segments } = coverage(windows, ctx.now.getTime(), horizon)
  const formatter = new Intl.DateTimeFormat('pl-PL', {
    timeZone: 'Europe/Warsaw',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  for (const s of segments.filter((s) => s.places > t.capacity)) {
    alerts.add('Day SPA ' + formatter.format(s.start) + ' · brakuje miejsc: ' + (s.places - t.capacity))
  }
  for (const v of visits) {
    if (v.late) alerts.add('Opóźnione wejście · ' + v.name)
    if (v.overrun) alerts.add('Przekroczony czas · ' + v.name)
  }
  return { visits, occupancy, capacity: t.capacity, alerts: [...alerts] }
}
