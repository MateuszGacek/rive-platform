import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BedDouble,
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  DoorOpen,
  House,
  Clock3,
  Leaf,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  SprayCan,
  Tickets,
  TreePine,
  UserRound,
  UsersRound,
  Waypoints,
} from 'lucide-react'
import { api, ApiError, type Dashboard, type Room } from '@rive/shared'
import { Alert, Brand, Button, Dialog, Field } from '@rive/shared/ui'
import '@rive/shared/style.css'
import { installCalendar } from '@rive/shared/calendar'
import './panel.css'
import { alertBooking, dateLabel, dayOf, value } from './format'
import { DeskContext, problem, roleName, who, type Overlay, type Section, type Staff } from './desk'
import { BookingList, Operations, RoomForm, SearchResults } from './operations'
import { BookingDetail, NewBooking, WalkIn, ChannelForm, ChannelLog } from './reservations'
import { Admin, Inbox, Marketing, Reports, Services, Shifts } from './office'

const nav = {
  today: ['Dziś', House],
  reservations: ['Rezerwacje', CalendarDays],
  rooms: ['Noclegi', BedDouble],
  spa: ['Day SPA', Leaf],
  guests: ['Goście', UsersRound],
  folios: ['Rachunki', ReceiptText],
  cleaning: ['Sprzątanie', SprayCan],
  reports: ['Raporty', ChartNoAxesColumn],
  marketing: ['Marketing', Megaphone],
  channel: ['Booking.com', Waypoints],
  sales: ['Vouchery i wydarzenia', Tickets],
  inbox: ['Wiadomości', Mail],
  shifts: ['Czas pracy', Clock3],
  team: ['Administracja', ShieldCheck],
} as const

const reception: Section[] = [
  'today',
  'reservations',
  'rooms',
  'spa',
  'guests',
  'folios',
  'cleaning',
  'channel',
  'sales',
  'inbox',
  'shifts',
]
const sections: Record<Staff['role'], Section[]> = {
  admin: Object.keys(nav) as Section[],
  reception,
  marketing: ['marketing', 'shifts'],
  housekeeping: ['cleaning', 'shifts'],
}

function Wordmark() {
  return (
    <div className="wordmark">
      <Brand />
      <TreePine size={23} strokeWidth={1.2} aria-hidden="true" />
      <span>Wellness Retreat</span>
    </div>
  )
}

function SignIn({ success, message }: { success: (user: Staff) => void; message: string }) {
  const [second, setSecond] = useState(false)
  const [error, setError] = useState(message)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (second) {
        await api('verify', { code: value(form, 'code') })
        success(await who())
      } else {
        await api('login', { email: value(form, 'email'), password: String(form.get('password')) })
        setSecond(true)
      }
    } catch (reason) {
      setError(problem(reason))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="sign-in">
      <article className="panel-card flow">
        <Wordmark />
        <h1>{second ? 'Potwierdź logowanie' : 'Panel pracownika'}</h1>
        <form className="flow" onSubmit={submit}>
          {second ? (
            <>
              <Field
                label="Kod weryfikacyjny"
                name="code"
                autoComplete="one-time-code"
                inputMode="numeric"
                autoFocus
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
              <small>Wpisz sześć cyfr z aplikacji uwierzytelniającej.</small>
            </>
          ) : (
            <>
              <Field label="Adres e-mail" name="email" type="email" autoComplete="username" required />
              <Field label="Hasło" name="password" type="password" autoComplete="current-password" required />
            </>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" loading={busy}>
            {second ? 'Potwierdź' : 'Zaloguj się'}
          </Button>
          {second && (
            <Button
              variant="tertiary"
              onClick={() => {
                setSecond(false)
                setError('')
              }}
            >
              Zmień konto
            </Button>
          )}
        </form>
        <small>Wersja lokalna · wyłącznie dane testowe</small>
      </article>
    </main>
  )
}

function App() {
  const [user, setUser] = useState<Staff | null>()
  const [message, setMessage] = useState('')
  useEffect(() => {
    who()
      .then(setUser)
      .catch((reason) => {
        if (!(reason instanceof ApiError && reason.status === 401)) setMessage(problem(reason))
        setUser(null)
      })
  }, [])
  if (user === undefined)
    return (
      <p className="wait" role="status">
        Sprawdzam sesję…
      </p>
    )
  if (!user) return <SignIn success={setUser} message={message} />
  return (
    <Workspace
      user={user}
      leave={(text) => {
        setMessage(text)
        setUser(null)
      }}
    />
  )
}

function Workspace({ user, leave }: { user: Staff; leave: (message: string) => void }) {
  const allowed = sections[user.role]
  const frontDesk = allowed.includes('today')
  const [section, setSection] = useState<Section>(allowed[0])
  const [overlay, open] = useState<Overlay | null>(null)
  const [search, setSearch] = useState('')
  const [data, setData] = useState<Dashboard>()
  const [rooms, setRooms] = useState<Room[]>([])
  const [today, setToday] = useState('')
  const [error, setError] = useState('')
  const [text, notice] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const request = useRef(0)
  const expired = useCallback(() => leave('Sesja wygasła. Zaloguj się ponownie.'), [leave])
  const refresh = useCallback(async () => {
    const n = ++request.current
    setRefreshing(true)
    try {
      if (frontDesk) {
        const response = await api('dashboard', {})
        if (n !== request.current) return
        const available = response.rooms.map((room) =>
          room.blockedUntil && room.blockedUntil <= response.now ? { ...room, blockedUntil: null } : room,
        )
        setData({ ...response, rooms: available })
        setToday(dayOf(response.now))
        setRooms(available)
      } else {
        const [date, units] = await Promise.all([
          api('clock', {}),
          user.role === 'housekeeping' ? api('rooms', {}) : [],
          who(),
        ])
        if (n !== request.current) return
        setToday(date.today)
        setRooms(
          units.map((room) =>
            room.blockedUntil && room.blockedUntil <= date.now ? { ...room, blockedUntil: null } : room,
          ),
        )
      }
      setError('')
    } catch (reason) {
      if (n !== request.current) return
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) expired()
      else setError(problem(reason))
    } finally {
      if (n === request.current) setRefreshing(false)
    }
  }, [frontDesk, expired, user.role])
  useEffect(() => {
    void refresh()
    const reload = () => {
      if (!document.hidden) void refresh()
    }
    const timer = window.setInterval(reload, 30000)
    document.addEventListener('visibilitychange', reload)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [refresh])

  useEffect(() => {
    function route() {
      const requested = location.hash.slice(1) as Section
      setSection(allowed.includes(requested) ? requested : allowed[0])
      open(null)
      notice('')
      window.scrollTo(0, 0)
    }
    route()
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [allowed])
  useEffect(() => {
    document.title = nav[section][0] + ' · rivé'
  }, [section])
  useEffect(() => {
    if (!text) return
    const timer = window.setTimeout(() => notice(''), 5500)
    return () => clearTimeout(timer)
  }, [text])

  function go(next: Section) {
    if (allowed.includes(next)) location.hash = next
    open(null)
  }
  function detail(id: string, folio = false) {
    open({ kind: 'booking', id, folio })
  }
  async function logout() {
    try {
      await api('logout', {})
      history.replaceState(null, '', location.pathname)
      leave('')
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) expired()
      else setError('Nie udało się wylogować. Sprawdź połączenie i spróbuj ponownie.')
      open(null)
    }
  }

  const problems = data?.bookings.filter(alertBooking) ?? []
  const alerts = data?.alerts.length ?? 0
  const navigation = (
    <nav aria-label="Panel pracownika">
      {allowed.map((item) => {
        const [label, Icon] = nav[item]
        return (
          <a
            key={item}
            href={'#' + item}
            aria-current={section === item ? 'page' : undefined}
            onClick={() => open(null)}
          >
            <Icon aria-hidden="true" size={21} />
            {label}
          </a>
        )
      })}
    </nav>
  )
  const searchBox = (
    <form
      className="quick-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        open({ kind: 'search' })
      }}
    >
      <Search aria-hidden="true" size={19} />
      <input
        type="search"
        aria-label="Szukaj rezerwacji, pokoju lub gościa"
        placeholder="Szukaj rezerwacji, pokoju, gościa…"
        value={search}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />
      {search && (
        <Button size="sm" type="submit" variant="tertiary">
          Szukaj
        </Button>
      )}
    </form>
  )
  const context = { user, today, data, rooms, open, go, detail, refresh, notice, expired }
  const current = overlay?.kind === 'booking' && data?.bookings.find((b) => b.id === overlay.id)
  const room = overlay?.kind === 'room' && rooms.find((unit) => unit.id === overlay.id)
  const headings = {
    menu: 'Menu',
    account: 'Moje konto',
    search: 'Wyszukaj w recepcji',
    alerts: 'Wymaga uwagi',
    new: 'Nowa rezerwacja',
    walk: 'Wejście bez rezerwacji',
    booking: current ? current.name : 'Rezerwacja',
    room: room ? 'Pokój ' + room.id : 'Pokój',
    ota: 'Import z Booking.com',
    manual: 'Ręczna aktualizacja kanału',
  }
  return (
    <DeskContext.Provider value={context}>
      <a
        className="skip"
        href="#content"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Przejdź do treści
      </a>
      <div className="workspace">
        <aside className="sidebar">
          <Wordmark />
          {navigation}
        </aside>
        <div className="page">
          <header className="topline">
            <div className="hamburger">
              <Button
                variant="tertiary"
                aria-label="Otwórz menu"
                aria-expanded={overlay?.kind === 'menu'}
                onClick={() => open({ kind: 'menu' })}
              >
                <Menu size={23} />
              </Button>
            </div>
            <div className="property">
              <MapPin size={20} aria-hidden="true" />
              rivé <span>Wellness Retreat</span>
            </div>
            {data && searchBox}
            <div className="top-actions">
              {data && (
                <Button
                  variant="tertiary"
                  aria-label={'Powiadomienia, ' + alerts}
                  onClick={() => open({ kind: 'alerts' })}
                >
                  <span className={alerts ? 'unread' : ''}>
                    <Bell size={20} />
                  </span>
                </Button>
              )}
              <Button variant="tertiary" aria-label="Moje konto" onClick={() => open({ kind: 'account' })}>
                <span className="avatar">
                  <UserRound size={19} />
                </span>
                <ChevronDown size={16} />
              </Button>
            </div>
          </header>
          <main className="workspace-main" tabIndex={-1} id="content">
            <div className="page-title">
              <h1>{section === 'today' ? 'Dziś w rivé' : nav[section][0]}</h1>
              {today && section === 'today' && (
                <span className="today-date">
                  <CalendarDays size={18} />
                  {dateLabel(today, true)}
                </span>
              )}
              {data && ['today', 'reservations', 'spa', 'rooms'].includes(section) && (
                <div className="controls">
                  {section !== 'rooms' && (
                    <Button variant="secondary" onClick={() => open({ kind: 'walk' })}>
                      <DoorOpen size={19} />
                      Wejście
                    </Button>
                  )}
                  <Button onClick={() => open({ kind: 'new', spa: section === 'spa' })}>
                    <Plus size={19} />
                    Nowa rezerwacja
                  </Button>
                </div>
              )}
            </div>
            {error && (
              <Alert tone="error">
                {error} {today && 'Dane mogą być nieaktualne.'}{' '}
                <Button size="sm" variant="secondary" loading={refreshing} onClick={() => void refresh()}>
                  Odśwież
                </Button>
              </Alert>
            )}
            {!today && !error && <p role="status">Pobieram dane obiektu…</p>}
            {today && (
              <section key={section} className="flow">
                {section === 'reports' ? (
                  <Reports />
                ) : section === 'marketing' ? (
                  <Marketing />
                ) : section === 'shifts' ? (
                  <Shifts />
                ) : section === 'inbox' ? (
                  <Inbox />
                ) : section === 'team' ? (
                  <Admin />
                ) : section === 'sales' ? (
                  <Services />
                ) : section === 'channel' ? (
                  <ChannelLog />
                ) : (
                  <Operations section={section} />
                )}
              </section>
            )}
            <footer className="panel-footer">
              <small>Wersja lokalna · dane testowe · {roleName[user.role]}</small>
              <Button variant="tertiary" size="sm" loading={refreshing} onClick={() => void refresh()}>
                <RefreshCw size={15} />
                Odśwież dane
              </Button>
            </footer>
          </main>
          {!overlay && <Notice text={text} />}
        </div>
      </div>
      {overlay && (
        <Dialog key={overlay.kind} title={headings[overlay.kind]} open onClose={() => open(null)}>
          <Notice text={text} />
          {overlay.kind === 'menu' && navigation}
          {overlay.kind === 'account' && (
            <div className="flow">
              <b>
                {user.name} · {roleName[user.role]}
              </b>
              <span>{user.email}</span>
              <Button variant="secondary" onClick={() => go('shifts')}>
                <Clock3 size={18} />
                Czas pracy
              </Button>
              <Button onClick={() => void logout()}>
                <LogOut size={18} />
                Wyloguj się
              </Button>
            </div>
          )}
          {overlay.kind === 'search' && data && <SearchResults initial={search} />}
          {overlay.kind === 'alerts' && data && (
            <div className="flow">
              {data.alerts.map((message) => (
                <Alert key={message} tone="warning">
                  {message}
                </Alert>
              ))}
              {problems.length > 0 && <BookingList bookings={problems} />}
              {!alerts && <p>Brak spraw do wyjaśnienia.</p>}
            </div>
          )}
          {overlay.kind === 'new' && <NewBooking spa={!!overlay.spa} firstNight={overlay.firstNight} />}
          {overlay.kind === 'walk' && <WalkIn />}
          {overlay.kind === 'booking' &&
            (current ? (
              <BookingDetail key={current.id} booking={current} folio={!!overlay.folio} />
            ) : (
              <p>Odśwież dane, aby zobaczyć szczegóły rezerwacji.</p>
            ))}
          {room && <RoomForm room={room} />}
          {overlay.kind === 'ota' && <ChannelForm booking={overlay.booking} />}
          {overlay.kind === 'manual' && <ChannelForm manual />}
        </Dialog>
      )}
    </DeskContext.Provider>
  )
}

function Notice({ text }: { text: string }) {
  return (
    <div role="status" className={text ? 'notice' : undefined}>
      {text}
    </div>
  )
}

installCalendar()
createRoot(document.getElementById('root')!).render(<App />)
