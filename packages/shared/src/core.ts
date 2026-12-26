import { z } from 'zod'
import { poolIds } from './lodging.js'

const id = z.string().trim().min(1).max(100)
const pool = z.enum(poolIds)
const day = z.iso.date()
const time = z.iso.time({ precision: -1 })
const timestamp = z.iso.datetime({ offset: true })
const text = z.string().trim().min(1).max(120)
const phone = z
  .string()
  .trim()
  .regex(/^[+()0-9 -]{5,24}$/)
const amount = z.int().positive().max(100_000_000)
const reference = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._:-]{1,120}$/)
const reason = z.string().trim().min(3).max(256)
const period = { from: day, to: day }
const stay = { ...period, guests: z.int().positive().max(100) }
const identify = z.strictObject({ id })
const visit = z.strictObject({ visitId: id })
const override = z.boolean().optional()
const empty = z.strictObject({})
const version = z.int().positive()
const sale = {
  id,
  payer: text.optional(),
  reference,
  paid: z.enum(['cash', 'card']).optional(),
}

export const coreSchemas = {
  catalog: empty,
  setPrice: z.strictObject({ id, amount: z.int().positive().max(1_000_000), version }),
  sellProduct: z.strictObject({
    ...sale,
    productId: id,
    version,
    quantity: z.int().positive().max(100),
  }),
  availability: z.strictObject(stay),
  calendar: z.strictObject({ from: day }),
  reserve: z.strictObject({
    ...stay,
    pool,
    name: text,
    email: z.email().max(254).optional(),
    phone: phone.optional(),
    arrivalTime: time.optional(),
    method: z.enum(['fast', 'transfer', 'phone']),
    total: amount.optional(),
    terms: z.literal('local-v1').optional(),
  }),
  booking: identify,
  payment: z.strictObject({
    id,
    amount,
    payer: text.optional(),
    reference,
    method: z.enum(['fast', 'transfer', 'cash', 'card', 'voucher']),
    paidAt: timestamp.optional(),
    restore: z.boolean().optional(),
  }),
  cancel: identify,
  reprice: z.strictObject({ id, ...period }),
  reschedule: z.strictObject({ id, ...period, total: amount }),
  expire: empty,
  ota: z.strictObject({
    externalRef: reference,
    action: z.enum(['create', 'change', 'cancel']),
    from: day.optional(),
    to: day.optional(),
    guests: stay.guests.optional(),
    pool: pool.optional(),
    name: text.optional(),
    total: amount.optional(),
    revision: z.int().positive().optional(),
  }),
  manualUpdate: z.strictObject({ pool, ...period, nightly: amount, available: z.int().nonnegative() }),
  dashboard: empty,
  report: z.strictObject({ from: day.optional(), to: day.optional() }),
  checkIn: z.strictObject({ id, roomId: id.optional(), override }),
  checkOut: z.strictObject({ id, override }),
  assignRoom: z.strictObject({ id, roomId: id, swapId: id.optional() }),
  roomStatus: z.strictObject({
    roomId: id,
    status: z.enum(['ready', 'dirty', 'cleaning']).optional(),
    blockedUntil: timestamp.nullable().optional(),
  }),
  charge: z.strictObject({
    ...sale,
    label: text,
    category: z.enum(['pos', 'massage', 'spa', 'other', 'breakfast', 'event']),
    amount,
  }),
  allocate: z.strictObject({ id, originalId: id, payer: text, amount }),
  correct: z.strictObject({ id, originalId: id, amount, reason, reference }),
  closeFolio: identify,
  spaAvailability: z.strictObject({ day }),
  spaReserve: z.strictObject({
    day,
    time,
    minutes: z.union([z.literal(60), z.literal(120), z.literal(240)]),
    guests: z.int().positive().max(500),
    name: text,
    phone,
    package: z.boolean().optional(),
    override,
  }),
  spaWalkIn: z.strictObject({
    name: text.optional(),
    phone: phone.optional(),
    package: z.boolean().optional(),
    override,
  }),
  spaEnter: z.strictObject({ visitId: id, override }),
  spaPause: visit,
  spaResume: visit,
  spaExit: z.strictObject({
    visitId: id,
    exitedAt: timestamp.optional(),
    reason: reason.optional(),
    targetId: id.optional(),
  }),
}

export type CoreInputs = { [K in keyof typeof coreSchemas]: z.infer<(typeof coreSchemas)[K]> }
export type PoolId = z.infer<typeof pool>

export interface CatalogItem {
  id: string
  name: string
  category: 'stay' | 'spa' | 'pos'
  amount: number
  version: number
  lowest: number
}

export interface Offer {
  pool: PoolId
  name: string
  capacity: number
  nightly: number
  available: boolean
  total: number
  deposit: number
}

export interface Room {
  id: string
  pool: PoolId
  status: 'ready' | 'dirty' | 'cleaning'
  blockedUntil: string | null
  nextArrival: string | null
}

export interface Entry {
  id: string
  bookingId: string
  kind: 'charge' | 'payment' | 'allocation' | 'correction' | 'refund'
  category: string
  label: string
  amount: number
  payer: string
  reference: string | null
  originalId: string | null
  reason: string | null
  at: string
  actor: string
  deposit: boolean
}

export interface GuestBooking {
  id: string
  from: string
  to: string
  pool: PoolId | 'spa'
  guests: number
  name: string
  email: string | null
  phone: string | null
  arrivalTime: string | null
  status:
    'hold' | 'confirmed' | 'expired' | 'cancelled' | 'checked_in' | 'checked_out' | 'conflict' | 'exception'
  total: number
  deposit: number
  expiresAt: string | null
  method: 'phone' | 'fast' | 'transfer' | 'ota' | 'spa'
  terms: string
  paid: number
  balance: number
}
export interface Booking extends GuestBooking {
  source: 'web' | 'phone' | 'ota' | 'spa'
  roomId: string | null
  externalRef: string | null
  closed: boolean
  sales: number
  entries: Entry[]
  balances: Record<string, number>
}

export function guestView(booking: Booking): GuestBooking {
  const {
    id,
    from,
    to,
    pool,
    guests,
    name,
    email,
    phone,
    arrivalTime,
    status,
    total,
    deposit,
    expiresAt,
    method,
    terms,
    paid,
    balance,
  } = booking
  return {
    id,
    from,
    to,
    pool,
    guests,
    name,
    email,
    phone,
    arrivalTime,
    status,
    total,
    deposit,
    expiresAt,
    method,
    terms,
    paid,
    balance,
  }
}

export interface Visit {
  chargeBookingId: string | null
  id: string
  bookingId: string
  name: string
  startsAt: string
  endsAt: string
  enteredAt: string | null
  exitedAt: string | null
  pausedAt: string | null
  package: boolean
  override: boolean
  cancelled: boolean
  late: boolean
  overrun: boolean
}
export type ChannelUpdate = CoreInputs['manualUpdate'] & {
  id: string
  actor: string
  at: string
}
export interface Dashboard {
  now: string
  bookings: Booking[]
  rooms: Room[]
  visits: Visit[]
  updates: ChannelUpdate[]
  occupancy: number
  capacity: number
  alerts: string[]
}
export interface Report {
  sales: number
  paid: number
  deposits: number
  corrections: number
  refunds: number
  balance: number
  byCategory: Record<string, number>
  byMethod: Record<string, number>
  entries: Entry[]
}
export interface Availability {
  offers: Offer[]
  sameDay: boolean
}
export interface SpaAvailability {
  day: string
  available: boolean
  opens: string
  closes: string
  minuteRate: number
  packagePrice: number
}

type Results = {
  catalog: { items: CatalogItem[] }
  setPrice: { items: CatalogItem[] }
  availability: Availability
  calendar: { days: ({ day: string } & Record<PoolId, number>)[] }
  reprice: { available: boolean; total: number }
  spaAvailability: SpaAvailability
  expire: { count: number; now: string }
  manualUpdate: ChannelUpdate
  dashboard: Dashboard
  report: Report
  roomStatus: Room
}
export type CoreOutputs = { [K in keyof CoreInputs]: K extends keyof Results ? Results[K] : Booking }
