import { lodging } from '@rive/shared'
import type { Booking, Entry, Room } from '@rive/shared/core'

const locale = 'pl-PL'
const zone = 'Europe/Warsaw'

export function money(grosze: number) {
  return (grosze / 100).toLocaleString(locale, { style: 'currency', currency: 'PLN' })
}

export function minor(input: string) {
  const match = input.trim().match(/^(\d+)(?:[.,](\d{1,2}))?$/)
  if (!match) throw new Error('Wpisz kwotę w złotych, np. 20,50.')
  const value = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(value)) throw new Error('Kwota jest za duża.')
  return value
}

export function dayOf(iso: string) {
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: zone })
}

export function addDays(day: string, count: number) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + count)
  return dayOf(date.toISOString())
}

export function dateLabel(iso: string, long = false) {
  const value = new Date(iso).toLocaleDateString(
    locale,
    long
      ? { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
      : { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' },
  )
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString(locale, { timeZone: zone, hour: '2-digit', minute: '2-digit' })
}

export function stamp(iso: string) {
  return dateLabel(iso) + ', ' + clock(iso)
}

export function when(booking: Booking) {
  if (booking.pool === 'spa') return dateLabel(booking.from)
  return dateLabel(booking.from) + ' – ' + dateLabel(booking.to)
}

export const pools = { ...lodging, spa: 'Day SPA' }
export const sources = { phone: 'Telefon', web: 'Strona WWW', ota: 'Booking.com', spa: 'Day SPA' }
export const roomStatus = { ready: 'Gotowy', dirty: 'Do sprzątania', cleaning: 'Sprzątanie' }
export const statuses = {
  hold: 'Czeka na zaliczkę',
  confirmed: 'Potwierdzona',
  checked_in: 'Na miejscu',
  checked_out: 'Zakończona',
  expired: 'Wygasła',
  cancelled: 'Anulowana',
  exception: 'Wpłata do wyjaśnienia',
  conflict: 'Konflikt terminów',
}
export const kinds = {
  charge: 'Pozycja',
  payment: 'Wpłata',
  correction: 'Korekta',
  refund: 'Zwrot',
  allocation: 'Przypisanie',
}
export const categories: Record<string, string> = {
  stay: 'Nocleg',
  lodging: 'Nocleg',
  accommodation: 'Nocleg',
  pos: 'Gastronomia',
  massage: 'Masaż',
  spa: 'Day SPA',
  other: 'Inne',
  deposit: 'Zaliczka',
  cash: 'Gotówka',
  card: 'Karta',
  transfer: 'Przelew',
  fast: 'Szybka płatność',
  breakfast: 'Śniadanie',
  voucher: 'Voucher',
  event: 'Wydarzenie',
}

export function alertBooking(booking: Booking) {
  return booking.status === 'conflict' || booking.status === 'exception'
}

export function tone(booking: Booking) {
  if (alertBooking(booking)) return 'error'
  if (booking.status === 'hold') return 'warning'
  if (['confirmed', 'checked_in'].includes(booking.status)) return 'success'
  return 'neutral'
}

export function match(booking: Booking, query: string) {
  const values = [
    booking.name,
    booking.id,
    booking.roomId,
    booking.externalRef,
    booking.email,
    booking.phone,
    pools[booking.pool],
  ]
  const normalized = (s: string) => s.toLocaleLowerCase(locale).replace(/\s/g, '')
  return values.some((value) => value && normalized(value).includes(normalized(query)))
}

export function roomState(room: Room, bookings: Booking[], today: string) {
  const current = bookings.find((b) => b.roomId === room.id && b.status === 'checked_in')
  const arrival = bookings.find((b) => b.roomId === room.id && b.status === 'confirmed' && b.from === today)
  if (room.blockedUntil) return { label: 'Blokada', group: 'blocked', booking: current ?? arrival }
  if (current) return { label: current.to <= today ? 'Wyjazd' : 'Zajęty', group: 'busy', booking: current }
  if (room.status !== 'ready') return { label: roomStatus[room.status], group: 'cleaning', booking: arrival }
  if (arrival) return { label: 'Przyjazd', group: 'arrival', booking: arrival }
  return { label: 'Wolny', group: 'free', booking: undefined }
}

export function entryTitle(entry: Entry) {
  return categories[entry.label] ?? entry.label ?? categories[entry.category] ?? kinds[entry.kind]
}

export function value(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim()
}
