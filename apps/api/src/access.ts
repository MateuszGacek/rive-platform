import type { Inputs, Role, Staff } from '@rive/shared'
import { eq } from 'drizzle-orm'
import { pgTable, text, boolean } from 'drizzle-orm/pg-core'
import { auth } from './auth.js'
import { db } from './db.js'
import { requireThat } from './core/common.js'
const employees = pgTable('staff', {
  id: text().primaryKey(),
  role: text().$type<Role>().notNull(),
  active: boolean().notNull(),
})
export type Action = keyof Inputs
const front: Role[] = ['admin', 'reception']
const all: Role[] = [...front, 'marketing', 'housekeeping']
const editors: Role[] = ['admin', 'marketing']
const manager: Role[] = ['admin']
const facilities: Role[] = [...front, 'housekeeping']
export const policy: Record<Action, Role[] | 'guest' | 'session'> = {
  clock: 'guest',
  availability: 'guest',
  spaAvailability: 'guest',
  guestReserve: 'guest',
  guestBooking: 'guest',
  guestPayment: 'guest',
  guestReprice: 'guest',
  reprice: front,
  guestCancel: 'guest',
  guestReschedule: 'guest',
  contact: 'guest',
  subscribe: 'guest',
  unsubscribe: 'guest',
  privacyRequest: 'guest',
  login: 'session',
  verify: 'session',
  logout: 'session',
  me: all,
  reserve: front,
  booking: front,
  payment: front,
  cancel: front,
  reschedule: front,
  ota: front,
  manualUpdate: front,
  catalog: front,
  setPrice: manager,
  sellProduct: front,
  calendar: front,
  dashboard: front,
  checkIn: front,
  checkOut: front,
  assignRoom: front,
  charge: front,
  allocate: front,
  correct: front,
  closeFolio: front,
  spaReserve: front,
  spaWalkIn: front,
  spaEnter: front,
  spaPause: front,
  spaResume: front,
  spaExit: front,
  rooms: facilities,
  roomStatus: facilities,
  report: manager,
  staff: manager,
  setAccess: manager,
  audit: manager,
  privacyCases: manager,
  resolveCase: manager,
  marketingSummary: editors,
  eventPages: editors,
  publishEvent: editors,
  cms: editors,
  publish: editors,
  shifts: all,
  startShift: all,
  endShift: all,
  saveShift: all,
  services: front,
  issueVoucher: front,
  redeemVoucher: front,
  createEvent: front,
  sellTickets: front,
  inbox: front,
  receipt: front,
  revokeLink: front,
}
export async function currentUser(cookie: string): Promise<Staff> {
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
  requireThat(session?.user.twoFactorEnabled, 'SESSION', 'Zaloguj się do panelu.', 401)
  const [staff] = await db.select().from(employees).where(eq(employees.id, session.user.id))
  requireThat(staff?.active, 'ACCESS', 'Konto nieaktywne.', 403)
  return { ...staff, name: session.user.name, email: session.user.email }
}
