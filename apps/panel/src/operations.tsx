import { poolIds } from '@rive/shared'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BedDouble,
  CalendarDays,
  Clock3,
  Leaf,
  LogIn,
  LogOut,
  SprayCan,
  TriangleAlert,
  UsersRound,
  BriefcaseBusiness,
} from 'lucide-react'
import { api, ApiError, type Booking, type Outputs, type Room } from '@rive/shared'
import { Alert, Badge, Button, Field, Select, Tabs } from '@rive/shared/ui'
import { problem, useAction, useDesk, useOperations, SubmitForm, type Section } from './desk'
import {
  addDays,
  alertBooking,
  clock,
  dateLabel,
  dayOf,
  match,
  money,
  pools,
  roomState,
  roomStatus,
  sources,
  stamp,
  statuses,
  tone,
  value,
  when,
} from './format'

export function BookingList({ bookings, folio = false }: { bookings: Booking[]; folio?: boolean }) {
  const { detail } = useDesk()
  if (!bookings.length) return <p className="empty">Brak rezerwacji w tym widoku.</p>
  return (
    <ul className="lines">
      {bookings.map((b) => (
        <li className="booking-line" key={b.id}>
          <div>
            <b>{b.name}</b>
            <small>
              {b.externalRef ?? b.id} · {sources[b.source]}
            </small>
          </div>
          <div>
            <b>
              {pools[b.pool]} {b.roomId}
            </b>
            <small>
              {when(b)} · {b.guests} os.
            </small>
          </div>
          <div>
            {folio ? (
              <>
                <b>{money(b.balance)}</b>
                <small>{b.closed ? 'Zamknięty' : 'Saldo'}</small>
              </>
            ) : (
              <Badge tone={tone(b)}>{statuses[b.status]}</Badge>
            )}
          </div>
          <Button size="sm" variant="secondary" onClick={() => detail(b.id, folio)}>
            {folio ? 'Rachunek' : 'Szczegóły'}
          </Button>
        </li>
      ))}
    </ul>
  )
}

export function SearchResults({ initial }: { initial: string }) {
  const { data, open } = useOperations()
  const [query, setQuery] = useState(initial)
  const rooms = data.rooms.filter((r) => query.trim() && r.id.includes(query.trim()))
  const matches = data.bookings.filter((b) => match(b, query))
  return (
    <div className="flow">
      <Field
        type="search"
        autoFocus
        label="Gość, telefon, pokój lub kod"
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
      />
      {!!rooms.length && (
        <div className="controls">
          {rooms.map((r) => (
            <Button key={r.id} variant="secondary" size="sm" onClick={() => open({ kind: 'room', id: r.id })}>
              Pokój {r.id}
            </Button>
          ))}
        </div>
      )}
      <BookingList bookings={matches} />
    </div>
  )
}

function Rooms({ cleaning = false }: { cleaning?: boolean }) {
  const { rooms, data, today, open } = useDesk()
  const [filter, setFilter] = useState('all')
  const rows = rooms.map((room) => ({ room, ...roomState(room, data?.bookings ?? [], today) }))
  if (cleaning)
    rows.sort(
      (a, b) =>
        Number(a.room.status === 'ready') - Number(b.room.status === 'ready') ||
        (a.room.nextArrival ?? 'z').localeCompare(b.room.nextArrival ?? 'z'),
    )
  const groups = cleaning
    ? { all: 'Wszystkie', dirty: 'Do sprzątania', cleaning: 'W toku', ready: 'Gotowe' }
    : {
        all: 'Wszystkie',
        busy: 'Zajęte',
        free: 'Wolne',
        cleaning: 'Sprzątanie',
        arrival: 'Przyjazdy',
        blocked: 'Blokady',
      }
  const result = (key: string) =>
    rows.filter((row) => key === 'all' || (cleaning ? row.room.status : row.group) === key)
  return (
    <article className="panel-card flow">
      <div className="between">
        <h2>{cleaning ? 'Gotowość pokoi' : 'Status pokoi'}</h2>
        <Tabs
          value={filter}
          onChange={setFilter}
          options={Object.entries(groups)
            .filter(([key]) => key === filter || result(key).length)
            .map(([key, label]) => ({ value: key, label: label + ' (' + result(key).length + ')' }))}
        />
      </div>
      {!result(filter).length && <p className="empty">Brak pokoi o wybranym statusie.</p>}
      <div className={'room-grid' + (cleaning ? ' cleaning' : '')}>
        {result(filter).map(({ room, group, label }) => {
          const Icon =
            room.status !== 'ready'
              ? SprayCan
              : group === 'blocked'
                ? TriangleAlert
                : group === 'arrival'
                  ? LogIn
                  : label === 'Wyjazd'
                    ? LogOut
                    : BedDouble
          return (
            <button
              key={room.id}
              type="button"
              className="room-tile"
              data-state={cleaning ? room.status : group}
              onClick={() => open({ kind: 'room', id: room.id })}
            >
              <strong>{room.id}</strong>
              <span>
                <Icon size={16} aria-hidden="true" />
                {cleaning ? roomStatus[room.status] : label}
              </span>
              {cleaning && (
                <small>
                  {room.nextArrival ? 'Przyjazd ' + dateLabel(room.nextArrival) : 'Brak przyjazdu'}
                </small>
              )}
            </button>
          )
        })}
      </div>
    </article>
  )
}

export function RoomForm({ room }: { room: Room }) {
  const { open, detail, data, today, user } = useDesk()
  const current = roomState(room, data?.bookings ?? [], today)
  const action = useAction()
  const canBlock = user.role !== 'housekeeping'
  const [mode, setMode] = useState('status')
  return (
    <div className="flow">
      <p>
        {pools[room.pool]} · {roomStatus[room.status]}
        {room.nextArrival && ' · Przyjazd ' + dateLabel(room.nextArrival)}
      </p>
      {current.booking && (
        <Button variant="secondary" onClick={() => detail(current.booking!.id)}>
          {current.booking.name} · Rezerwacja
        </Button>
      )}
      {room.blockedUntil && <Alert tone="warning">Pokój wyłączony do {stamp(room.blockedUntil)}.</Alert>}
      {canBlock && (
        <Tabs
          value={mode}
          onChange={setMode}
          options={[
            { value: 'status', label: 'Sprzątanie' },
            { value: 'block', label: 'Blokada techniczna' },
          ]}
        />
      )}
      <SubmitForm
        action={action}
        label={mode === 'status' ? 'Zapisz gotowość' : room.blockedUntil ? 'Zdejmij blokadę' : 'Wyłącz pokój'}
        submit={(form) => {
          const update =
            mode === 'status'
              ? { status: value(form, 'status') as Room['status'] }
              : { blockedUntil: room.blockedUntil ? null : new Date(value(form, 'until')).toISOString() }
          action.run(
            (key) => api('roomStatus', { roomId: room.id, ...update }, key),
            'Zapisano stan pokoju ' + room.id + '.',
            () => open(null),
          )
        }}
      >
        {mode === 'status' ? (
          <Select label="Stan pokoju" name="status" defaultValue={room.status}>
            {Object.entries(roomStatus).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        ) : (
          !room.blockedUntil && (
            <Field type="datetime-local" label="Koniec blokady (czas urządzenia)" name="until" required />
          )
        )}
      </SubmitForm>
    </div>
  )
}

function Plan() {
  const { data, today, detail, go, open } = useOperations()
  const jobs = [
    ...data.bookings
      .filter(
        (b) =>
          alertBooking(b) ||
          (b.pool !== 'spa' &&
            ((b.from === today && b.status === 'confirmed') || (b.to <= today && b.status === 'checked_in'))),
      )
      .map((b) => ({
        id: b.id,
        Icon: alertBooking(b) ? TriangleAlert : BedDouble,
        time: b.arrivalTime && b.status === 'confirmed' ? b.arrivalTime : '',
        title: alertBooking(b)
          ? statuses[b.status]
          : b.status === 'checked_in'
            ? 'Wymeldowanie'
            : 'Zameldowanie',
        subtitle: b.name + ' · ' + pools[b.pool] + ' ' + (b.roomId ?? ''),
        status: alertBooking(b) ? 'Pilne' : 'Do obsługi',
        onClick: () => detail(b.id),
      })),
    ...data.rooms
      .filter((r) => r.status !== 'ready')
      .map((r) => ({
        id: r.id,
        Icon: SprayCan,
        time: '',
        title: 'Sprzątanie pokoju ' + r.id,
        subtitle: r.nextArrival ? 'Przyjazd ' + dateLabel(r.nextArrival) : pools[r.pool],
        status: r.status === 'cleaning' ? 'W toku' : 'Do obsługi',
        onClick: () => open({ kind: 'room', id: r.id }),
      })),
    ...data.visits
      .filter((v) => !v.exitedAt && !v.cancelled && (dayOf(v.startsAt) === today || v.enteredAt))
      .map((v) => ({
        id: v.id,
        Icon: Leaf,
        time: clock(v.startsAt),
        title: 'Day SPA · ' + v.name,
        subtitle: v.package ? 'Pakiet 4 godziny' : 'Wejście dzienne',
        status: v.pausedAt ? 'Przerwa' : v.enteredAt ? 'Na miejscu' : v.late ? 'Spóźnienie' : 'Zaplanowane',
        onClick: () => detail(v.bookingId),
      })),
  ].sort(
    (a, b) => Number(b.status === 'Pilne') - Number(a.status === 'Pilne') || a.time.localeCompare(b.time),
  )
  const [all, setAll] = useState(false)
  return (
    <article className="panel-card plan">
      <div className="between">
        <h2>Plan operacyjny na dziś</h2>
        {jobs.length > 6 ? (
          <Button size="sm" variant="tertiary" onClick={() => setAll(!all)}>
            {all ? 'Pokaż mniej' : 'Wszystkie zadania'}
            <ArrowRight size={16} />
          </Button>
        ) : (
          <Button size="sm" variant="tertiary" onClick={() => go('reservations')}>
            Rezerwacje
            <ArrowRight size={16} />
          </Button>
        )}
      </div>
      {data.alerts.map((message) => (
        <Alert key={message} tone="warning">
          {message}
        </Alert>
      ))}
      {!jobs.length && <p className="empty">Na dziś nie ma zadań do obsłużenia.</p>}
      <ul className="lines">
        {jobs.slice(0, all ? undefined : 6).map(({ id, Icon, time, title, subtitle, status, onClick }) => (
          <li key={id}>
            <button className="task" type="button" onClick={onClick}>
              <span>{time || 'Dziś'}</span>
              <Icon size={21} aria-hidden="true" />
              <span>
                <b>{title}</b>
                <small>{subtitle}</small>
              </span>
              <Badge
                tone={
                  status === 'Pilne'
                    ? 'error'
                    : status === 'Na miejscu' || status === 'W toku'
                      ? 'success'
                      : 'neutral'
                }
              >
                {status}
              </Badge>
            </button>
          </li>
        ))}
      </ul>
    </article>
  )
}

function Today() {
  const { data, today, detail, go } = useOperations()
  const upcoming = data.bookings
    .filter((b) => b.status === 'confirmed' && b.from >= today && b.from < addDays(today, 7))
    .sort((a, b) => a.from.localeCompare(b.from))
  const arrivals = data.bookings.filter(
    (b) =>
      b.pool !== 'spa' && b.from === today && ['confirmed', 'checked_in', 'checked_out'].includes(b.status),
  )
  const departures = data.bookings.filter(
    (b) =>
      b.pool !== 'spa' && b.to === today && ['checked_in', 'checked_out', 'confirmed'].includes(b.status),
  )
  const items = [
    {
      label: 'Przyjazdy',
      Icon: BriefcaseBusiness,
      count: arrivals.length,
      subtitle: 'dzisiaj',
      target: 'rooms',
    },
    { label: 'Wyjazdy', Icon: BedDouble, count: departures.length, subtitle: 'dzisiaj', target: 'rooms' },
    { label: 'SPA na miejscu', Icon: Leaf, count: data.occupancy, subtitle: 'osób teraz', target: 'spa' },
    {
      label: 'Nadchodzące rezerwacje',
      Icon: CalendarDays,
      count: upcoming.length,
      subtitle: 'w najbliższych 7 dniach',
      target: 'reservations',
    },
  ] as const
  const booking = arrivals[0] ?? upcoming[0] ?? data.bookings.find((b) => b.status === 'checked_in')
  return (
    <>
      <div className="metrics">
        {items.map(({ label, Icon, count, subtitle, target }) => (
          <button type="button" key={label} className="panel-card metric" onClick={() => go(target)}>
            <span className="metric-icon">
              <Icon size={31} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <span>
              <b>{label}</b>
              <strong>{count}</strong>
              <small>{subtitle}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="day-grid">
        <Plan />
        <div className="flow">
          <Rooms />
          {booking ? (
            <article className="panel-card flow">
              <div className="between">
                <h2>Rezerwacja {booking.externalRef ?? booking.id.slice(0, 12)}</h2>
                <Badge tone={tone(booking)}>{statuses[booking.status]}</Badge>
              </div>
              <div className="facts">
                <div>
                  <BedDouble aria-hidden="true" size={20} />
                  <span>
                    <b>
                      {pools[booking.pool]} {booking.roomId}
                    </b>
                    <small>{when(booking)}</small>
                  </span>
                </div>
                <div>
                  <UsersRound aria-hidden="true" size={20} />
                  <span>
                    <b>{booking.name}</b>
                    <small>Liczba osób · {booking.guests}</small>
                  </span>
                </div>
                <div>
                  <Clock3 aria-hidden="true" size={20} />
                  <span>
                    <b>{sources[booking.source]}</b>
                    <small>{booking.arrivalTime || 'Bez godziny'}</small>
                  </span>
                </div>
              </div>
              <div className="between">
                <small>Kod rezerwacji · {booking.id}</small>
                <Button variant="secondary" size="sm" onClick={() => detail(booking.id)}>
                  Szczegóły
                </Button>
              </div>
            </article>
          ) : (
            <article className="panel-card flow">
              <h2>Najbliższa rezerwacja</h2>
              <p>Brak potwierdzonych rezerwacji w nadchodzącym tygodniu.</p>
            </article>
          )}
        </div>
      </div>
    </>
  )
}

function Calendar() {
  const { today, open, expired, data } = useOperations()
  const [from, setFrom] = useState(today)
  const [days, setDays] = useState<Outputs['calendar']['days']>()
  const [error, setError] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    setDays((current) => (current?.[0]?.day === from ? current : undefined))
    if (!from || from < today) {
      setError('Wybierz dzisiejszą lub późniejszą datę.')
      return
    }
    setError('')
    api('calendar', { from })
      .then((result) => {
        if (active) setDays(result.days)
      })
      .catch((reason) => {
        if (!active) return
        if (reason instanceof ApiError && [401, 403].includes(reason.status)) expired()
        else setError(problem(reason))
      })
    return () => {
      active = false
    }
  }, [from, today, expired, data, attempt])

  const previous = from ? addDays(from, -7) : today
  const weekday = new Intl.DateTimeFormat('pl-PL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Warsaw',
  })
  return (
    <article className="panel-card flow">
      <div className="between">
        <div>
          <h2>Wolne noclegi</h2>
          <small>Wybierz typ noclegu i pierwszą noc pobytu. Liczby pokazują wolne jednostki.</small>
        </div>
        <div className="controls filter calendar-controls">
          <Field
            type="date"
            label="Pierwszy dzień"
            min={today}
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={!from || from <= today}
            onClick={() => setFrom(previous < today ? today : previous)}
          >
            <span className="week-long">Poprzedni tydzień</span>
            <span className="week-short">−7 dni</span>
          </Button>
          <Button size="sm" variant="tertiary" onClick={() => setFrom(today)}>
            Dziś
          </Button>
          <Button size="sm" variant="secondary" disabled={!from} onClick={() => setFrom(addDays(from, 7))}>
            <span className="week-long">Następny tydzień</span>
            <span className="week-short">+7 dni</span>
          </Button>
        </div>
      </div>
      {error ? (
        <Alert tone="error">
          {error}{' '}
          <Button size="sm" variant="secondary" onClick={() => retry(attempt + 1)}>
            Ponów
          </Button>
        </Alert>
      ) : !days ? (
        <p role="status">Sprawdzam dostępność na 14 nocy…</p>
      ) : (
        <ul className="night-grid">
          {days.map((row) => (
            <li key={row.day}>
              <time dateTime={row.day}>{weekday.format(new Date(row.day))}</time>
              {poolIds.map((pool) => (
                <Button
                  key={pool}
                  size="sm"
                  variant="secondary"
                  disabled={!row[pool]}
                  aria-label={pools[pool] + ' · ' + row[pool] + ' · ' + dateLabel(row.day)}
                  onClick={() => open({ kind: 'new', firstNight: { day: row.day, pool } })}
                >
                  {pools[pool]} · {row[pool]}
                </Button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function Directory({ section }: { section: Section }) {
  const { data, go } = useOperations()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const filtered = data.bookings.filter((b) => match(b, query))
  const list = filtered.filter((b) => {
    if (section === 'rooms') return b.pool !== 'spa'
    if (section === 'spa') return b.pool === 'spa' && (filter === 'all' || b.status === filter)
    if (section === 'folios')
      return (
        (b.entries.length > 0 ||
          ['confirmed', 'checked_in', 'checked_out', 'exception'].includes(b.status)) &&
        (filter === 'all' ||
          (filter === 'open' && !b.closed) ||
          (filter === 'closed' && b.closed) ||
          (filter === 'due' && b.status === 'checked_out' && b.balance > 0))
      )
    return filter === 'all' || b.status === filter || (filter === 'issues' && alertBooking(b))
  })
  const guests = new Map<string, Booking[]>()
  if (section === 'guests')
    for (const booking of list) {
      const key = booking.name + '|' + (booking.email || booking.phone || booking.id)
      guests.set(key, [...(guests.get(key) ?? []), booking])
    }
  return (
    <>
      {section === 'rooms' && (
        <>
          <Rooms />
          <Calendar />
        </>
      )}
      {section === 'spa' && (
        <article className="panel-card flow">
          <h2>Obecność i rezerwacje</h2>
          <div className="between">
            <strong>Na miejscu · {data.occupancy}</strong>
            <span>Próg operacyjny · {data.capacity}</span>
            <span>
              Oczekujące wejścia dziś ·{' '}
              {
                data.visits.filter(
                  (v) => !v.cancelled && !v.enteredAt && dayOf(v.startsAt) === dayOf(data.now),
                ).length
              }
            </span>
          </div>
          {data.alerts.map((message) => (
            <Alert key={message} tone="warning">
              {message}
            </Alert>
          ))}
        </article>
      )}
      <article className="panel-card flow">
        <div className="between">
          <h2>
            {section === 'guests'
              ? 'Historia gości'
              : section === 'folios'
                ? 'Rozliczenia'
                : section === 'spa'
                  ? 'Wizyty'
                  : section === 'rooms'
                    ? 'Pobyty'
                    : 'Wszystkie rezerwacje'}
          </h2>
          {section === 'reservations' && (
            <Button variant="secondary" size="sm" onClick={() => go('channel')}>
              Import z Booking.com
            </Button>
          )}
        </div>
        <Field
          label="Szukaj po nazwisku, telefonie, pokoju lub kodzie"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
        {section === 'folios' && (
          <Tabs
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Wszystkie' },
              { value: 'open', label: 'Otwarte' },
              { value: 'due', label: 'Po wyjeździe z zaległością' },
              { value: 'closed', label: 'Zamknięte' },
            ]}
          />
        )}
        {['reservations', 'spa'].includes(section) && (
          <Tabs
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Wszystkie' },
              { value: 'confirmed', label: 'Potwierdzone' },
              { value: 'checked_in', label: 'Na miejscu' },
              { value: 'checked_out', label: 'Zakończone' },
              ...(section === 'reservations'
                ? [
                    { value: 'hold', label: 'Oczekujące' },
                    { value: 'issues', label: 'Do wyjaśnienia' },
                  ]
                : []),
            ]}
          />
        )}
        {section === 'guests' && guests.size ? (
          Array.from(guests, ([key, history]) => (
            <details key={key}>
              <summary>
                {history[0].name} · {history[0].email || history[0].phone || history[0].id} ({history.length})
              </summary>
              <BookingList bookings={history} />
            </details>
          ))
        ) : (
          <BookingList bookings={list} folio={section === 'folios'} />
        )}
      </article>
    </>
  )
}

export function Operations({ section }: { section: Section }) {
  if (section === 'cleaning') return <Rooms cleaning />
  if (section === 'today') return <Today />
  return <Directory section={section} />
}
