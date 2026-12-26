import { lodging } from '@rive/shared'
import type { PoolClient } from 'pg'
import type { CoreInputs } from '@rive/shared/core'
import { type Action, type Context, localDay, lockInventory, recordTerms, rooms } from './common.js'
import { catalog, priceContext, sellProduct, setPrice } from './catalog.js'
import {
  allocate,
  append,
  booking,
  charge,
  closeFolio,
  correct,
  listBookings,
  postStay,
  report,
} from './ledger.js'
import {
  assignRoom,
  availability,
  calendar,
  cancel,
  checkIn,
  checkOut,
  expireStays,
  manualUpdate,
  ota,
  payment,
  reserve,
  reprice,
  reschedule,
  roomStatus,
} from './stays.js'
import {
  expireVisits,
  spaAvailability,
  spaEnter,
  spaExit,
  spaPause,
  spaReserve,
  spaResume,
  spaSummary,
  spaWalkIn,
} from './spa.js'

export { CoreError, type Context } from './common.js'
export { guestView } from '@rive/shared/core'

export const expire: Action<'expire'> = async (db, _, ctx) => {
  await lockInventory(db)
  const count = (await expireStays(db, ctx)) + (await expireVisits(db, ctx))
  return { count, now: ctx.now.toISOString() }
}

export const dashboard: Action<'dashboard'> = async (db, _, ctx) => {
  const bookings = await listBookings(db, ctx)
  const spa = await spaSummary(db, ctx)
  const { rows } = await db.query(`SELECT id,pool,starts_on::text AS "from",ends_on::text AS "to",
    nightly,available,actor,at FROM channel_updates ORDER BY at DESC`)
  const updates = rows.map((row) => ({ ...row, at: row.at.toISOString() }))
  const alerts = spa.alerts
  for (const b of bookings) {
    if (b.status === 'conflict') alerts.push('Konflikt Booking · ' + b.externalRef)
    if (b.status === 'exception' && !b.closed) alerts.push('Wpłata do wyjaśnienia · ' + b.name)
    if (b.status === 'checked_out' && b.balance) alerts.push('Otwarte saldo · ' + b.name)
  }
  const blocked = await db.query(
    `SELECT r.id,b.guest_name FROM bookings b JOIN rooms r ON r.id=b.inventory_id
    WHERE b.status IN ('confirmed','hold','checked_in')
      AND r.blocked_until > greatest($1::timestamptz, b.starts_on::timestamp AT TIME ZONE 'Europe/Warsaw')`,
    [ctx.now],
  )
  for (const row of blocked.rows) alerts.push('Blokada jednostki ' + row.id + ' · ' + row.guest_name)
  return { ...spa, now: ctx.now.toISOString(), bookings, rooms: await rooms(db), updates, alerts }
}

export const coreActions: { [K in keyof CoreInputs]: Action<K> } = {
  catalog,
  setPrice,
  sellProduct,
  availability,
  calendar,
  reserve,
  payment,
  booking,
  cancel,
  reprice,
  reschedule,
  expire,
  ota,
  manualUpdate,
  dashboard,
  report,
  checkIn,
  checkOut,
  assignRoom,
  roomStatus,
  charge,
  allocate,
  correct,
  closeFolio,
  spaAvailability,
  spaReserve,
  spaWalkIn,
  spaEnter,
  spaExit,
  spaPause,
  spaResume,
}

// Extend existing local installations once per missing type, preserving edited rates.
export async function seedLodging(db: PoolClient) {
  await db.query("UPDATE room_types SET capacity=6 WHERE id='apartament' AND capacity=4")
  const samples = [
    ['double', 'P01', 2, 31000],
    ['standard', 'P02', 2, 35000],
    ['garden', 'P03', 2, 41000],
    ['deluxe', 'P04', 2, 47000],
    ['cabin', 'D01', 2, 55000],
    ['chalet', 'D02', 6, 85000],
  ] as const
  for (const [pool, room, capacity, nightly] of samples) {
    await db.query(
      `WITH added AS (
      INSERT INTO room_types (id,name,capacity,nightly) VALUES ($1,$2,$3,$4)
      ON CONFLICT (id) DO NOTHING RETURNING id
    ) INSERT INTO rooms (id,pool) SELECT $5,id FROM added`,
      [pool, lodging[pool], capacity, nightly, room],
    )
  }
}

export async function seedCore(db: PoolClient, ctx: Context) {
  await lockInventory(db)
  await priceContext(db, ctx)
  await db.query('SELECT seed_pos_prices()')
  await db.query(`INSERT INTO room_types (id,name,capacity,nightly) VALUES
    ('studio','Studio',2,50000),('apartament','Apartament',4,75000);
    INSERT INTO rooms (id,pool) VALUES ('S01','studio'),('A01','apartament'),('A02','apartament');
    INSERT INTO spa_tariff (opens,closes,capacity,minute_rate,package_price)
      VALUES ('10:00','21:00',40,100,15000);`)
  const day = localDay(ctx.now)
  const { rows } = await db.query(
    `INSERT INTO bookings
    (id,source,pool,guest_name,email,guests,starts_on,ends_on,status,method,terms,total,deposit,
     created_at,inventory_id,room_id) VALUES
    ('bc45045c-f804-40af-89db-db8fd9c90d02','phone','apartament','Gość Alfa','alfa@example.test',2,
     $1::date,$1::date+2,'confirmed','phone','local-v1',150000,0,$2,'A01','A01'),
    ('6a7c535a-56ab-4b46-8c76-04db6d2fd0ef','phone','apartament','Gość Beta','beta@example.test',3,
     $1::date-2,$1::date,'checked_in','phone','local-v1',150000,0,$2,'A02','A02')
    RETURNING id`,
    [day, ctx.now],
  )
  for (const { id } of rows) {
    await recordTerms(db, id, ctx)
    await postStay(db, id, ctx)
  }
  await append(
    db,
    '6a7c535a-56ab-4b46-8c76-04db6d2fd0ef',
    {
      kind: 'payment',
      category: 'cash',
      label: 'Wpłata',
      amount: 150000,
      payer: 'Gość Beta',
      reference: 'payment:fixture-beta',
    },
    ctx,
  )
  const {
    rows: [schedule],
  } = await db.query(
    `SELECT CASE WHEN ($1::timestamptz AT TIME ZONE 'Europe/Warsaw')::time <= '16:00'
    THEN $2::date ELSE $2::date+1 END::text AS day`,
    [ctx.now, day],
  )
  await spaReserve(
    db,
    {
      day: schedule.day,
      time: '16:00',
      minutes: 120,
      guests: 2,
      name: 'Grupa Gamma',
      phone: '000000000',
    },
    ctx,
  )
  await seedLodging(db)
}
