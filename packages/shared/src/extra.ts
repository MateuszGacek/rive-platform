import { z } from 'zod'
import { coreSchemas, type GuestBooking, type Room } from './core.js'
const empty = z.strictObject({})
const id = z.string().min(1).max(100)
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const email = z.email().max(254)
const guest = z.strictObject({ id, token })
const amount = z.int().min(1).max(10000000)
const date = z.iso.datetime({ offset: true })
const short = z.string().trim().min(1).max(100)
const publication = z.strictObject({
  title: short,
  description: z.string().trim().min(1).max(450),
  photo: z.enum(['forest', 'room', 'spa']),
  version: z.int().positive(),
})
export const extraSchemas = {
  clock: empty,
  login: z.strictObject({ email, password: z.string().min(1).max(128) }),
  verify: z.strictObject({ code: z.string().regex(/^\d{6}$/) }),
  logout: empty,
  me: empty,
  guestReserve: coreSchemas.reserve.extend({
    method: z.enum(['fast', 'transfer']),
    email,
    terms: z.literal('local-v1'),
    total: coreSchemas.reschedule.shape.total,
  }),
  guestBooking: guest,
  guestPayment: guest,
  guestCancel: guest,
  guestReprice: coreSchemas.reprice.extend({ token }),
  guestReschedule: coreSchemas.reschedule.extend({ token }),
  revokeLink: z.strictObject({ id }),
  contact: z.strictObject({ email, message: z.string().trim().min(2).max(1500) }),
  subscribe: z.strictObject({ email, consent: z.literal(true) }),
  unsubscribe: z.strictObject({ token }),
  eventPages: empty,
  publishEvent: z.strictObject({
    id,
    description: z.string().trim().min(1).max(450),
    published: z.boolean(),
    version: z.int().nonnegative(),
  }),
  marketingSummary: empty,
  cms: empty,
  publish: publication,
  rooms: empty,
  staff: empty,
  setAccess: z.strictObject({ id, active: z.boolean() }),
  shifts: empty,
  startShift: empty,
  endShift: empty,
  saveShift: z.strictObject({ id: id.optional(), start: date, end: date }),
  services: empty,
  issueVoucher: z.strictObject({ amount }),
  redeemVoucher: z.strictObject({ code: short, id, amount }),
  createEvent: z.strictObject({
    name: short,
    startsAt: date,
    endsAt: date.optional(),
    spaPlaces: z.int().min(1).max(40).optional(),
    capacity: z.int().min(1).max(500),
    price: amount,
  }),
  sellTickets: z.strictObject({ eventId: id, id, guests: z.int().min(1).max(500) }),
  inbox: empty,
  audit: empty,
  receipt: z.strictObject({ id, kind: z.enum(['consumer', 'business']) }),
  privacyRequest: z.strictObject({ email, kind: z.enum(['access', 'restrict', 'erase', 'correct']) }),
  privacyCases: empty,
  resolveCase: z.strictObject({ id }),
}
export type ExtraInputs = { [K in keyof typeof extraSchemas]: z.infer<(typeof extraSchemas)[K]> }
export type Role = 'admin' | 'reception' | 'marketing' | 'housekeeping'
export interface Staff {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
}
export interface Shift {
  id: string
  start: string
  end: string | null
}
export interface Voucher {
  code: string
  amount: number
  remaining: number
}
export interface EventInfo {
  id: string
  name: string
  startsAt: string
  endsAt: string | null
  spaPlaces: number | null
  capacity: number
  price: number
  sold: number
}
export type EventPage = ExtraInputs['publishEvent'] & Pick<EventInfo, 'name' | 'price' | 'startsAt'>
export type Publication = ExtraInputs['publish']
export interface ServiceState {
  vouchers: Voucher[]
  events: EventInfo[]
}
type Results = {
  eventPages: { events: EventPage[] }
  publishEvent: { events: EventPage[] }
  marketingSummary: { confirmed: number; inquiries: number }
  clock: { today: string; now: string }
  me: Staff
  staff: Staff[]
  rooms: Room[]
  shifts: Shift[]
  guestReserve: { booking: GuestBooking; token: string }
  guestBooking: GuestBooking & {
    original?: Pick<GuestBooking, 'from' | 'to' | 'guests' | 'total' | 'deposit' | 'terms'> & {
      pool: 'studio' | 'apartament'
    }
  }
  guestPayment: GuestBooking
  guestCancel: GuestBooking
  guestReprice: { available: boolean; total: number }
  guestReschedule: GuestBooking
  subscribe: { token: string }
  cms: Publication
  publish: Publication
  services: ServiceState
  issueVoucher: Voucher
  inbox: { email: string; message: string; at: string }[]
  audit: { actor: string; action: string; at: string; result: string }[]
  receipt: { number: string; kind: string; total: number }
  privacyCases: {
    id: string
    email: string
    kind: string
    status: string
    messageCount: number
    protectedCount: number
  }[]
}
export type ExtraOutputs = { [K in keyof ExtraInputs]: K extends keyof Results ? Results[K] : { ok: true } }
