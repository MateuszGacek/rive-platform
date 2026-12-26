import { poolIds } from '@rive/shared'
import { useEffect, useState } from 'react'
import { api, ApiError, type Booking, type CoreInputs, type PoolId, type Visit } from '@rive/shared'
import { Alert, Badge, Button, Checkbox, Field, Select, Tabs } from '@rive/shared/ui'
import { Approval, Price, SubmitForm, problem, useAction, useOperations, type FirstNight } from './desk'
import {
  addDays,
  clock,
  dateLabel,
  minor,
  money,
  pools,
  roomStatus,
  sources,
  stamp,
  statuses,
  tone,
  value,
  when,
} from './format'
import { BookingList } from './operations'
import { Folio } from './folio'

function PhoneFields({ walk = false }: { walk?: boolean }) {
  return (
    <>
      <Field name="name" label={walk ? 'Nazwisko' : 'Imię i nazwisko'} maxLength={120} required={!walk} />
      <Field name="phone" label="Telefon" type="tel" minLength={5} maxLength={24} required={!walk} />
    </>
  )
}

function StayForm({
  booking,
  done,
  firstNight,
}: {
  booking?: Booking
  done?: () => void
  firstNight?: FirstNight
}) {
  const { today, detail, expired } = useOperations()
  const action = useAction()
  const [from, setFrom] = useState(booking?.from ?? firstNight?.day ?? today)
  const [to, setTo] = useState(booking?.to ?? addDays(from, 1))
  const [guests, setGuests] = useState(String(booking?.guests ?? 2))
  const [pool, setPool] = useState<PoolId>(
    firstNight?.pool ?? (booking && booking.pool !== 'spa' ? booking.pool : 'studio'),
  )
  const [total, setTotal] = useState<number>()
  const [error, setError] = useState('')
  const bookingId = booking?.id
  useEffect(() => {
    let current = true
    setTotal(undefined)
    setError('')
    if (!from || !to || from >= to || !Number(guests)) {
      setError('Wybierz daty pobytu i liczbę osób.')
      return
    }
    const quote = bookingId
      ? api('reprice', { id: bookingId, from, to })
      : api('availability', { from, to, guests: Number(guests) }).then((data) =>
          data.offers.find((o) => o.pool === pool),
        )
    quote
      .then((result) => {
        if (!current) return
        if (!result?.available) setError('Brak dostępności dla wybranego pobytu.')
        else setTotal(result.total)
      })
      .catch((reason) => {
        if (!current) return
        if (reason instanceof ApiError && [401, 403].includes(reason.status)) expired()
        else setError(problem(reason))
      })
    return () => {
      current = false
    }
  }, [from, to, guests, pool, bookingId, expired])
  return (
    <SubmitForm
      action={action}
      label={booking ? 'Zapisz zmianę terminu' : 'Potwierdź rezerwację'}
      submit={(form) => {
        if (!total || error) throw new Error('Najpierw wybierz dostępny termin.')
        if (booking) {
          action.run(
            (key) => api('reschedule', { id: booking.id, from, to, total }, key),
            'Zmieniono termin pobytu.',
            done,
          )
          return
        }
        const input = {
          name: value(form, 'name'),
          phone: value(form, 'phone'),
          email: value(form, 'email') || undefined,
          arrivalTime: value(form, 'arrivalTime') || undefined,
          pool,
          guests: Number(guests),
          from,
          to,
          total,
        }
        action.run(
          (key) => api('reserve', { ...input, method: 'phone' }, key),
          'Potwierdzono rezerwację telefoniczną.',
          (b) => detail(b.id),
        )
      }}
    >
      <Field
        required
        name="from"
        label="Przyjazd"
        type="date"
        min={today}
        value={from}
        onChange={(event) => {
          const day = event.target.value
          setFrom(day)
          if (day && to <= day) setTo(addDays(day, 1))
        }}
      />
      <Field
        required
        name="to"
        label="Wyjazd"
        type="date"
        min={from ? addDays(from, 1) : today}
        value={to}
        onChange={(e) => setTo(e.target.value)}
      />
      {!booking && (
        <>
          <Select
            label="Rodzaj noclegu"
            name="pool"
            value={pool}
            onChange={(e) => setPool(e.target.value as PoolId)}
          >
            {poolIds.map((id) => (
              <option key={id} value={id}>
                {pools[id]}
              </option>
            ))}
          </Select>
          <Field
            name="guests"
            type="number"
            label="Liczba gości"
            required
            min={1}
            max={100}
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
          />
        </>
      )}
      <div className="span">
        <Alert tone={error ? 'warning' : total ? 'success' : 'info'}>
          {error ||
            (total
              ? 'Cały pobyt · ' + money(total) + (booking ? '' : ' · telefonicznie bez zaliczki')
              : 'Sprawdzam dostępność…')}
        </Alert>
      </div>
      {!booking && (
        <>
          <PhoneFields />
          <Field type="email" name="email" label="E-mail (opcjonalnie)" maxLength={254} />
          <Field type="time" name="arrivalTime" label="Godzina przyjazdu (opcjonalnie)" />
        </>
      )}
    </SubmitForm>
  )
}

function SpaForm({ walk = false }: { walk?: boolean }) {
  const { today, data, detail } = useOperations()
  const action = useAction()
  const [kind, setKind] = useState('120')
  const [day, setDay] = useState(today)
  const [hours, setHours] = useState('')
  useEffect(() => {
    if (walk || !day) return
    let active = true
    setHours('')
    api('spaAvailability', { day })
      .then((d) => {
        if (active) setHours(d.opens + ' – ' + d.closes)
      })
      .catch(() => {
        if (active) setHours('Nie udało się odczytać godzin otwarcia.')
      })
    return () => {
      active = false
    }
  }, [day, walk])
  return (
    <SubmitForm
      action={action}
      label={walk ? 'Zarejestruj wejście' : 'Zarezerwuj wejście'}
      submit={(form) => {
        const name = value(form, 'name')
        const phone = value(form, 'phone')
        if (!phone && !name) throw new Error('Wpisz telefon lub nazwisko.')
        const extra = { package: kind === 'package', override: form.has('override') }
        if (walk) {
          action.run(
            (key) => api('spaWalkIn', { name: name || undefined, phone: phone || undefined, ...extra }, key),
            'Zarejestrowano wejście.',
            (b) => detail(b.id),
          )
        } else {
          const input = {
            day,
            time: value(form, 'time'),
            minutes: (extra.package ? 240 : Number(kind)) as 60 | 120 | 240,
            guests: Number(value(form, 'guests')),
            name,
            phone,
            ...extra,
          }
          action.run(
            (key) => api('spaReserve', input, key),
            'Zapisano rezerwację Day SPA.',
            (b) => detail(b.id),
          )
        }
      }}
    >
      {walk ? (
        <p className="span">
          Na miejscu · {data.occupancy}. Próg · {data.capacity}. Podaj nazwisko lub telefon osoby wchodzącej.
        </p>
      ) : (
        <>
          <Field
            type="date"
            name="day"
            label="Dzień wizyty"
            min={today}
            required
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
          <Field type="time" name="time" label="Początek wizyty" required />
          <small className="span" role="status">
            Godziny otwarcia · {hours || 'Sprawdzam…'}
          </small>
          <Field
            name="guests"
            type="number"
            label="Liczba osób"
            required
            min={1}
            max={500}
            defaultValue={1}
          />
        </>
      )}
      <Select name="kind" label="Rodzaj wizyty" value={kind} onChange={(e) => setKind(e.target.value)}>
        {!walk && <option value="60">1 godzina</option>}
        <option value="120">{walk ? 'Wejście minutowe' : '2 godziny'}</option>
        {!walk && <option value="240">4 godziny · minutowo</option>}
        <option value="package">Pakiet 4 godziny</option>
      </Select>
      <PhoneFields walk={walk} />
      <Approval code={action.code} />
    </SubmitForm>
  )
}

export function WalkIn() {
  return <SpaForm walk />
}

export function NewBooking({ spa, firstNight }: { spa: boolean; firstNight?: FirstNight }) {
  const [type, setType] = useState(spa ? 'spa' : 'stay')
  return (
    <div className="flow">
      <Tabs
        value={type}
        onChange={setType}
        options={[
          { value: 'stay', label: 'Nocleg' },
          { value: 'spa', label: 'Day SPA' },
        ]}
      />
      {type === 'spa' ? <SpaForm /> : <StayForm firstNight={firstNight} />}
    </div>
  )
}

function VisitRow({ visit: v }: { visit: Visit }) {
  const { data, detail } = useOperations()
  const action = useAction()
  const [adjust, setAdjust] = useState(false)
  const [target, setTarget] = useState('')
  const stays = data.bookings.filter((b) => b.status === 'checked_in' && b.pool !== 'spa' && !b.closed)
  const destination = stays.find((b) => b.id === target)
  const targetMissing = !!target && !destination
  const chargedTo = data.bookings.find((b) => b.id === v.chargeBookingId)
  const visitId = v.id
  function finish(exitedAt?: string, reason?: string) {
    if (targetMissing) throw new Error('Wskazany rachunek został zamknięty. Wybierz inny.')
    const targetId = destination?.id
    action.run(
      (key) => api('spaExit', { visitId, targetId, exitedAt, reason }, key),
      destination ? 'Zakończono wizytę. Rachunek pobytu · ' + destination.name : 'Zakończono wizytę.',
      () => {
        if (targetId) detail(targetId, true)
      },
    )
  }
  return (
    <div className="line flow">
      <div className="between">
        <b>{v.name}</b>
        <Badge tone={v.late || v.overrun ? 'warning' : v.enteredAt && !v.exitedAt ? 'success' : 'neutral'}>
          {v.cancelled
            ? 'Anulowana'
            : v.exitedAt
              ? 'Wyjście ' + clock(v.exitedAt)
              : v.pausedAt
                ? 'Przerwa'
                : v.enteredAt
                  ? 'Wejście ' + clock(v.enteredAt)
                  : v.late
                    ? 'Spóźnienie'
                    : 'Oczekuje'}
        </Badge>
      </div>
      <small>
        Plan {clock(v.startsAt)} – {clock(v.endsAt)} · {v.package ? 'Pakiet 4 h' : 'Minutowo'}
        {v.override && ' · wyjątek'}
        {v.overrun && ' · przekroczono czas'}
      </small>
      {chargedTo && chargedTo.id !== v.bookingId && (
        <Button size="sm" variant="secondary" onClick={() => detail(chargedTo.id, true)}>
          Opłata na rachunku · {chargedTo.name} · pokój {chargedTo.roomId}
        </Button>
      )}
      {!v.exitedAt &&
        !v.cancelled &&
        (!v.enteredAt ? (
          <SubmitForm
            action={action}
            label="Zarejestruj wejście"
            submit={(form) => {
              const override = form.has('override')
              action.run((key) => api('spaEnter', { visitId, override }, key), 'Zarejestrowano wejście.')
            }}
          >
            <Approval code={action.code} />
          </SubmitForm>
        ) : (
          <div className="flow">
            <Select
              label="Rachunek za wejście"
              value={target}
              disabled={action.locked}
              onChange={(e) => {
                setTarget(e.target.value)
                action.clearError()
              }}
            >
              <option value="">Rachunek tej wizyty</option>
              {targetMissing && (
                <option value={target} disabled>
                  Rachunek niedostępny
                </option>
              )}
              {stays.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} · pokój {b.roomId} · {b.id}
                </option>
              ))}
            </Select>
            {targetMissing && <Alert tone="error">Wskazany rachunek jest niedostępny. Wybierz inny.</Alert>}
            <div className="controls">
              <Button
                size="sm"
                variant="secondary"
                disabled={action.locked}
                onClick={() => {
                  action.run(
                    (key) => api(v.pausedAt ? 'spaResume' : 'spaPause', { visitId }, key),
                    v.pausedAt ? 'Wznowiono naliczanie.' : 'Wstrzymano naliczanie.',
                  )
                }}
              >
                {v.pausedAt ? 'Wznów' : 'Wstrzymaj'}
              </Button>
              <Button size="sm" disabled={action.locked || targetMissing} onClick={() => finish()}>
                Zakończ wizytę
              </Button>
              <Button size="sm" variant="tertiary" onClick={() => setAdjust(!adjust)}>
                Inna godzina wyjścia
              </Button>
            </div>
            {adjust ? (
              <SubmitForm
                action={action}
                label="Potwierdź wyjście"
                submit={(form) => {
                  const exitedAt = new Date(value(form, 'exitedAt')).toISOString()
                  const reason = value(form, 'reason')
                  finish(exitedAt, reason)
                }}
              >
                <Field name="exitedAt" label="Wyjście (czas urządzenia)" type="datetime-local" required />
                <Field name="reason" label="Uzasadnienie" minLength={3} maxLength={256} required />
              </SubmitForm>
            ) : (
              action.feedback
            )}
          </div>
        ))}
    </div>
  )
}

function StayActions({ booking: b }: { booking: Booking }) {
  const { data, today } = useOperations()
  const action = useAction()
  const [mode, setMode] = useState('default')
  const [room, setRoom] = useState(b.roomId ?? '')
  const id = b.id
  const swap = data.bookings.find(
    (other) =>
      other.id !== b.id &&
      other.roomId === room &&
      other.from < b.to &&
      other.to > b.from &&
      ['confirmed', 'checked_in'].includes(other.status),
  )
  const checkIn = b.status === 'confirmed' && b.from <= today && b.to > today
  const checkOut = b.status === 'checked_in'
  const assignable = ['confirmed', 'checked_in', 'conflict'].includes(b.status)
  if (!assignable) return null
  return (
    <div className="flow">
      {b.status === 'conflict' && (
        <>
          <Alert tone="error">
            Wymagany przydział zastępczy lub zmiana rezerwacji w kanale. Sprawdź pozostałe zobowiązania.
          </Alert>
          <BookingList
            bookings={data.bookings.filter(
              (other) =>
                other.id !== id &&
                other.pool === b.pool &&
                other.from < b.to &&
                other.to > b.from &&
                ['confirmed', 'checked_in', 'hold'].includes(other.status),
            )}
          />
        </>
      )}
      {mode === 'default' ? (
        <>
          <div className="controls">
            {checkIn && (
              <Button
                disabled={action.locked}
                onClick={() => action.run((key) => api('checkIn', { id }, key), 'Zameldowano gościa.')}
              >
                Zamelduj
              </Button>
            )}
            {checkOut && (
              <Button
                disabled={action.locked}
                onClick={() => action.run((key) => api('checkOut', { id }, key), 'Wymeldowano gościa.')}
              >
                Wymelduj
              </Button>
            )}
            <Button variant="secondary" onClick={() => setMode('assign')}>
              {b.roomId ? 'Zmień pokój' : 'Przydziel pokój'}
            </Button>
            {b.status === 'confirmed' && b.from >= addDays(today, 7) && b.source !== 'ota' && !b.closed && (
              <Button variant="tertiary" onClick={() => setMode('dates')}>
                Zmień termin
              </Button>
            )}
          </div>
          {action.feedback}
          {((action.code === 'DIRTY' && checkIn) || (action.code === 'BALANCE' && checkOut)) &&
            !action.locked && (
              <Button
                variant="secondary"
                onClick={() => {
                  action.run(
                    (key) => api(checkIn ? 'checkIn' : 'checkOut', { id, override: true }, key),
                    checkIn ? 'Zameldowano z wyjątkiem.' : 'Wymeldowano z otwartym rachunkiem.',
                  )
                }}
              >
                Potwierdź wyjątek po sprawdzeniu
              </Button>
            )}
        </>
      ) : (
        <>
          <Button size="sm" variant="tertiary" onClick={() => setMode('default')}>
            Wróć do pobytu
          </Button>
          {mode === 'dates' ? (
            <StayForm booking={b} done={() => setMode('default')} />
          ) : (
            <SubmitForm
              action={action}
              label={swap ? 'Zamień pokoje' : 'Zapisz przydział'}
              submit={() => {
                const swapId = swap?.id
                action.run(
                  (key) => api('assignRoom', { id, roomId: room, swapId }, key),
                  'Zapisano przydział pokoju.',
                  () => setMode('default'),
                )
              }}
            >
              <Select
                name="room"
                label="Pokój"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                required
              >
                <option value="">Wybierz pokój</option>
                {data.rooms.map((r) => (
                  <option key={r.id} value={r.id} disabled={!!r.blockedUntil && r.blockedUntil > data.now}>
                    {r.id} · {pools[r.pool]} · {roomStatus[r.status]}
                  </option>
                ))}
              </Select>
              {swap && (
                <div className="span">
                  <Checkbox
                    required
                    label={'Zamień przydział z rezerwacją ' + swap.id + ' (' + swap.name + ')'}
                  />
                </div>
              )}
            </SubmitForm>
          )}
        </>
      )}
    </div>
  )
}

export function BookingDetail({ booking: b, folio }: { booking: Booking; folio: boolean }) {
  const { data, open } = useOperations()
  const [tab, setTab] = useState(folio ? 'folio' : 'booking')
  const action = useAction()
  const visits = data.visits.filter((v) => v.bookingId === b.id)
  return (
    <div className="flow">
      <div className="between">
        <small>
          {b.externalRef ?? b.id} · {sources[b.source]}
        </small>
        <Badge tone={tone(b)}>{statuses[b.status]}</Badge>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'booking', label: 'Rezerwacja' },
          { value: 'folio', label: 'Rachunek' },
        ]}
      />
      {tab === 'folio' ? (
        <Folio booking={b} />
      ) : (
        <>
          <div className="flow">
            <div className="between">
              <h3>
                {pools[b.pool]} {b.roomId}
              </h3>
              <span>
                {b.guests} os. · {when(b)}
              </span>
            </div>
            {b.arrivalTime && <span>Planowany przyjazd · {b.arrivalTime}</span>}
            <span>{[b.phone, b.email].filter(Boolean).join(' · ')}</span>
            {b.pool !== 'spa' && (
              <p>
                Cena pobytu · {money(b.total)}
                {b.deposit > 0 && ' · Zaliczka ' + money(b.deposit)}
              </p>
            )}
            {b.status === 'hold' && b.expiresAt && (
              <Alert tone="warning">Blokada do {stamp(b.expiresAt)}. Wpłatę potwierdź na rachunku.</Alert>
            )}
            {b.status === 'exception' && (
              <Alert tone="error">
                Wpłata wymaga uzgodnienia z gościem. Sprawdź historię rachunku i dostępność.
              </Alert>
            )}
            {b.pool !== 'spa' && <StayActions booking={b} />}
            {b.source === 'ota' && ['confirmed', 'conflict'].includes(b.status) && (
              <Button variant="secondary" onClick={() => open({ kind: 'ota', booking: b })}>
                Zmień lub anuluj w imporcie
              </Button>
            )}
            {visits.map((visit) => (
              <VisitRow key={visit.id} visit={visit} />
            ))}
            <Button variant="secondary" onClick={() => setTab('folio')}>
              Otwórz rachunek · {money(b.balance)}
            </Button>
          </div>
          {(b.source === 'web' ||
            (b.source !== 'ota' && !b.closed && ['confirmed', 'hold'].includes(b.status))) && (
            <details>
              <summary>Pozostałe czynności</summary>
              <div className="flow">
                {b.source === 'web' && (
                  <SubmitForm
                    action={action}
                    label="Unieważnij link gościa"
                    destructive
                    submit={() =>
                      action.run((key) => api('revokeLink', { id: b.id }, key), 'Unieważniono link gościa.')
                    }
                  >
                    <div className="span">
                      <Checkbox label="Potwierdzam odebranie dostępu przez link" required />
                    </div>
                  </SubmitForm>
                )}
                {!b.closed && ['confirmed', 'hold'].includes(b.status) && (
                  <SubmitForm
                    action={action}
                    label="Anuluj rezerwację"
                    destructive
                    submit={() =>
                      action.run((key) => api('cancel', { id: b.id }, key), 'Anulowano rezerwację.')
                    }
                  >
                    <div className="span">
                      <Checkbox required label="Potwierdzam anulowanie po uzgodnieniu z gościem" />
                    </div>
                  </SubmitForm>
                )}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  )
}

export function ChannelLog() {
  const { data, open } = useOperations()
  const bookings = data.bookings.filter((b) => b.source === 'ota')
  return (
    <>
      <Alert tone="info">
        Lokalna symulacja. Import i zapis ręcznych aktualizacji dotyczą wyłącznie danych testowych.
      </Alert>
      <article className="panel-card flow">
        <div className="between">
          <h2>Rezerwacje Booking.com</h2>
          <Button onClick={() => open({ kind: 'ota' })}>Importuj rezerwację</Button>
        </div>
        <BookingList bookings={bookings} />
      </article>
      <article className="panel-card flow">
        <div className="between">
          <h2>Ręczne aktualizacje kanału</h2>
          <Button variant="secondary" onClick={() => open({ kind: 'manual' })}>
            Zapisz aktualizację
          </Button>
        </div>
        {!data.updates.length && <p>Brak zarejestrowanych aktualizacji cen i dostępności.</p>}
        <ul className="lines">
          {data.updates.map((u) => (
            <li className="between" key={u.id}>
              <div>
                <b>
                  {pools[u.pool]} · {dateLabel(u.from)} – {dateLabel(u.to)}
                </b>
                <small>
                  {stamp(u.at)} · {u.actor}
                </small>
              </div>
              <span>
                {money(u.nightly)} / noc · wolne jednostki {u.available}
              </span>
            </li>
          ))}
        </ul>
      </article>
    </>
  )
}

export function ChannelForm({ booking, manual = false }: { booking?: Booking; manual?: boolean }) {
  const { today, detail, open } = useOperations()
  const action = useAction()
  const [mode, setMode] = useState<CoreInputs['ota']['action']>(booking ? 'change' : 'create')
  return (
    <SubmitForm
      action={action}
      label={
        manual
          ? 'Potwierdź odnotowanie aktualizacji'
          : mode === 'cancel'
            ? 'Potwierdź anulowanie'
            : 'Zapisz import'
      }
      destructive={mode === 'cancel'}
      submit={(form) => {
        const period = {
          from: value(form, 'from'),
          to: value(form, 'to'),
          pool: value(form, 'pool') as PoolId,
        }
        if (manual) {
          const input = {
            ...period,
            nightly: minor(value(form, 'amount')),
            available: Number(value(form, 'available')),
          }
          action.run(
            (key) => api('manualUpdate', input, key),
            'Zarejestrowano ręczną aktualizację.',
            () => open(null),
          )
        } else {
          const externalRef = value(form, 'externalRef')
          const details =
            mode === 'cancel'
              ? {}
              : {
                  ...period,
                  name: value(form, 'name'),
                  guests: Number(value(form, 'guests')),
                  total: minor(value(form, 'amount')),
                }
          action.run(
            (key) => api('ota', { ...details, externalRef, action: mode }, key),
            'Zapisano wynik importu.',
            (b) => detail(b.id),
          )
        }
      }}
    >
      <small className="span">Symulacja lokalna · bez połączenia z Booking.com.</small>
      {!manual && (
        <>
          <Field
            name="externalRef"
            label="Numer Booking.com"
            defaultValue={booking?.externalRef ?? ''}
            readOnly={!!booking}
            required
            maxLength={120}
          />
          <Select
            name="action"
            label="Operacja"
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
          >
            {!booking && <option value="create">Nowa rezerwacja</option>}
            <option value="change">Zmiana</option>
            <option value="cancel">Anulowanie</option>
          </Select>
        </>
      )}
      {mode !== 'cancel' && (
        <>
          <Field
            name="from"
            label="Od"
            type="date"
            defaultValue={booking?.from ?? today}
            min={today}
            required
          />
          <Field
            name="to"
            label="Do"
            type="date"
            defaultValue={booking?.to ?? addDays(today, 1)}
            min={addDays(today, 1)}
            required
          />
          <Select name="pool" label="Nocleg" defaultValue={booking?.pool}>
            {poolIds.map((id) => (
              <option key={id} value={id}>
                {pools[id]}
              </option>
            ))}
          </Select>
          <Price label={manual ? 'Cena za noc (zł)' : 'Pełna cena (zł)'} initial={booking?.total} />
          {manual ? (
            <Field type="number" min={0} required name="available" label="Wolne jednostki" />
          ) : (
            <>
              <Field name="name" label="Gość" required maxLength={120} defaultValue={booking?.name} />
              <Field
                name="guests"
                type="number"
                label="Liczba gości"
                required
                min={1}
                defaultValue={booking?.guests ?? 2}
              />
            </>
          )}
        </>
      )}
    </SubmitForm>
  )
}
