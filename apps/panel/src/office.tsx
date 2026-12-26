import { useState, type ReactNode } from 'react'
import { api, type CatalogItem, type Publication, type Shift, type Staff } from '@rive/shared'
import { Alert, Badge, Button, Checkbox, Field, Select, Tabs } from '@rive/shared/ui'
import { Price, SubmitForm, useResource, roleName, useAction, useDesk, useOperations } from './desk'
import { addDays, categories, minor, money, stamp, value } from './format'
import { History } from './folio'
import { EventEditor } from './event-editor'

function Summary({ title, groups }: { title: string; groups: Record<string, number> }) {
  return (
    <article className="panel-card flow">
      <h2>{title}</h2>
      {!Object.keys(groups).length && <p>Brak operacji w tym okresie.</p>}
      <ul className="lines">
        {Object.entries(groups).map(([label, amount]) => (
          <li className="between" key={label}>
            <span>{categories[label] ?? label}</span>
            <b>{money(amount)}</b>
          </li>
        ))}
      </ul>
    </article>
  )
}

export function Reports() {
  const { detail } = useDesk()
  const { data, status, change, busy, error } = useResource('report')
  return (
    <>
      <article className="panel-card flow">
        <h2>Sprzedaż i rozliczenia</h2>
        <form
          className="controls filter"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const end = value(form, 'to')
            change({ from: value(form, 'from') || undefined, to: end ? addDays(end, 1) : undefined })
          }}
        >
          <Field name="from" type="date" label="Od dnia" />
          <Field name="to" type="date" label="Do dnia włącznie" />
          <Button type="submit" loading={busy}>
            Pokaż raport
          </Button>
        </form>
        <small>Wartości w PLN według czasu zapisu w obiekcie. Puste daty obejmują całą historię.</small>
        {status}
      </article>
      {data && !error && !busy && (
        <>
          <div className="office-grid">
            <Summary title="Sprzedaż po korektach" groups={data.byCategory} />
            <Summary title="Wpłaty po zwrotach" groups={data.byMethod} />
            <Summary
              title="Wynik operacji"
              groups={{
                'Sprzedaż po korektach': data.sales,
                'Wpłaty po zwrotach': data.paid,
                Różnica: data.balance,
              }}
            />
            <Summary
              title="W tym"
              groups={{ Zaliczki: data.deposits, Korekty: data.corrections, Zwroty: data.refunds }}
            />
          </div>
          <article className="panel-card flow">
            <h2>Operacje źródłowe</h2>
            {!data.entries.length && <p>Brak wpisów w tym okresie.</p>}
            {Array.from(new Set(data.entries.map((e) => e.bookingId)), (id) => (
              <details key={id}>
                <summary>Rachunek {id}</summary>
                <Button size="sm" variant="secondary" onClick={() => detail(id, true)}>
                  Otwórz rachunek
                </Button>
                <History entries={data.entries.filter((e) => e.bookingId === id)} />
              </details>
            ))}
          </article>
        </>
      )}
    </>
  )
}

const web = 'http://127.0.0.1:' + (location.port === '5174' ? 4322 : 4321)
function Editor({ initial, reload }: { initial: Publication; reload: () => void }) {
  const [draft, setDraft] = useState(initial)
  const action = useAction()
  return (
    <div className="office-grid">
      <article className="panel-card flow">
        <h2>Oferta noclegów · wersja {initial.version}</h2>
        <SubmitForm
          action={action}
          label="Opublikuj lokalnie"
          submit={() => {
            action.run(
              (key) => api('publish', draft, key),
              'Opublikowano ofertę na lokalnej stronie.',
              reload,
            )
          }}
        >
          <div className="span">
            <Field
              name="title"
              label="Tytuł"
              required
              maxLength={100}
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </div>
          <label className="span rv-field">
            Opis
            <textarea
              name="description"
              rows={6}
              className="rv-input"
              required
              maxLength={450}
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
          </label>
          <Select
            name="photo"
            label="Zdjęcie"
            value={draft.photo}
            onChange={(event) => setDraft({ ...draft, photo: event.target.value as Publication['photo'] })}
          >
            <option value="room">Pokój</option>
            <option value="spa">SPA</option>
            <option value="forest">Las</option>
          </Select>
        </SubmitForm>
        <Button variant="tertiary" onClick={reload}>
          Wczytaj opublikowaną wersję
        </Button>
      </article>
      <article className="panel-card flow">
        <div className="between">
          <h2>Podgląd</h2>
          <a href={web + '/#published'} target="_blank" rel="noreferrer">
            Otwórz stronę
          </a>
        </div>
        <img className="preview" alt="" src={web + '/images/' + draft.photo + '.webp'} />
        <h3>{draft.title}</h3>
        <p>{draft.description}</p>
      </article>
    </div>
  )
}

export function Marketing() {
  const { data, status, load } = useResource('cms')
  const summary = useResource('marketingSummary')
  return (
    <>
      {summary.status}
      {summary.data && !summary.status && (
        <div className="office-grid">
          <article className="panel-card between">
            <h2>Aktywne rezerwacje ze strony</h2>
            <strong>{summary.data.confirmed}</strong>
          </article>
          <article className="panel-card between">
            <h2>Zapytania z formularza</h2>
            <strong>{summary.data.inquiries}</strong>
          </article>
        </div>
      )}
      {status}
      {data && !status && <Editor key={data.version} initial={data} reload={load} />}
      <EventEditor />
    </>
  )
}

function localTime(iso: string) {
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
function dateInput(data: FormData, key: string) {
  return new Date(value(data, key)).toISOString()
}

function ShiftForm({ row, done }: { row?: Shift; done: () => void }) {
  const action = useAction()
  return (
    <SubmitForm
      action={action}
      label={row ? 'Zapisz korektę' : 'Dodaj wpis'}
      submit={(form) => {
        const input = { id: row?.id, start: dateInput(form, 'start'), end: dateInput(form, 'end') }
        action.run((key) => api('saveShift', input, key), 'Zapisano czas pracy.', done)
      }}
    >
      <Field
        name="start"
        label="Początek (czas urządzenia)"
        type="datetime-local"
        required
        defaultValue={row ? localTime(row.start) : undefined}
      />
      <Field
        name="end"
        label="Koniec (czas urządzenia)"
        type="datetime-local"
        required
        defaultValue={row?.end ? localTime(row.end) : undefined}
      />
    </SubmitForm>
  )
}

export function Shifts() {
  const { data, status, load } = useResource('shifts')
  const [edit, setEdit] = useState<Shift | 'new'>()
  const action = useAction()
  const ongoing = data?.find((s) => !s.end)
  return (
    <article className="panel-card flow">
      <div className="between">
        <h2>Moja ewidencja</h2>
        {data && (
          <div className="controls">
            <Button variant="secondary" onClick={() => setEdit('new')}>
              Wpisz ręcznie
            </Button>
            <Button
              loading={action.busy}
              disabled={action.locked}
              onClick={() => {
                action.run(
                  (key) => api(ongoing ? 'endShift' : 'startShift', {}, key),
                  ongoing ? 'Zakończono zmianę.' : 'Rozpoczęto zmianę.',
                  load,
                )
              }}
            >
              {ongoing ? 'Zakończ zmianę' : 'Rozpocznij zmianę'}
            </Button>
          </div>
        )}
      </div>
      {status}
      {action.feedback}
      {edit && (
        <>
          <ShiftForm
            key={edit === 'new' ? 'new' : edit.id}
            row={edit === 'new' ? undefined : edit}
            done={() => {
              setEdit(undefined)
              void load()
            }}
          />
          <Button size="sm" variant="tertiary" onClick={() => setEdit(undefined)}>
            Anuluj edycję
          </Button>
        </>
      )}
      {data && !data.length && <p>Brak wpisów czasu pracy.</p>}
      <ul className="lines">
        {data?.map((row) => (
          <li key={row.id} className="between">
            <b>
              {stamp(row.start)} – {row.end ? stamp(row.end) : 'w toku'}
            </b>
            {row.end && (
              <Button variant="secondary" size="sm" onClick={() => setEdit(row)}>
                Popraw
              </Button>
            )}
          </li>
        ))}
      </ul>
    </article>
  )
}

function AccessRow({ user, done }: { user: Staff; done: () => void }) {
  const { user: current } = useDesk()
  const action = useAction()
  const [confirm, setConfirm] = useState(false)
  const label = user.active ? 'Dezaktywuj konto' : 'Aktywuj konto'
  return (
    <li className="flow">
      <div className="between">
        <div>
          <b>
            {user.name} · {roleName[user.role]}
          </b>
          <small>{user.email}</small>
        </div>
        <Badge tone={user.active ? 'success' : 'neutral'}>{user.active ? 'Aktywne' : 'Nieaktywne'}</Badge>
        {user.id !== current.id && (
          <Button size="sm" variant="secondary" onClick={() => setConfirm(!confirm)}>
            {confirm ? 'Anuluj' : label}
          </Button>
        )}
      </div>
      {confirm && (
        <SubmitForm
          label={label}
          action={action}
          destructive={user.active}
          submit={() => {
            action.run(
              (key) => api('setAccess', { id: user.id, active: !user.active }, key),
              'Zmieniono dostęp pracownika.',
              () => {
                setConfirm(false)
                done()
              },
            )
          }}
        >
          <div className="span">
            <Checkbox
              required
              label={'Potwierdzam zmianę dostępu dla ' + user.email + ' i zakończenie sesji.'}
            />
          </div>
        </SubmitForm>
      )}
    </li>
  )
}

function Collection<T>({
  title,
  rows,
  status,
  render,
}: {
  title: string
  rows?: T[]
  status: ReactNode
  render: (row: T, index: number) => ReactNode
}) {
  return (
    <article className="panel-card flow">
      <h2>{title}</h2>
      {status}
      {rows && !rows.length && <p>Brak wpisów.</p>}
      <ul className="lines">{rows?.map(render)}</ul>
    </article>
  )
}

export function Admin() {
  const [tab, choose] = useState('staff')
  return (
    <>
      <Tabs
        value={tab}
        onChange={choose}
        options={[
          { value: 'staff', label: 'Konta' },
          { value: 'catalog', label: 'Cennik' },
          { value: 'rights', label: 'Wnioski o dane' },
          { value: 'audit', label: 'Dziennik operacji' },
        ]}
      />
      {tab === 'staff' && <StaffList />}
      {tab === 'catalog' && <Prices />}
      {tab === 'rights' && <Privacy />}
      {tab === 'audit' && <Audit />}
    </>
  )
}

function Prices() {
  const { data, status, load } = useResource('catalog')
  const [selected, select] = useState('')
  function reload() {
    select('')
    void load()
  }
  return (
    <>
      <Alert tone="info">
        Lokalny cennik testowy. Zmiany dotyczą nowych wycen. Kwoty zapisane wcześniej na rachunkach i w
        rezerwacjach pozostaną bez zmian.
      </Alert>
      <Collection
        title="Ceny produktów i usług"
        rows={status ? undefined : data?.items}
        status={status}
        render={(item) => (
          <Tariff key={item.id} item={item} reload={reload} selected={selected} select={select} />
        )}
      />
    </>
  )
}

function Tariff({
  item,
  reload,
  selected,
  select,
}: {
  item: CatalogItem
  reload: () => void
  selected: string
  select: (id: string) => void
}) {
  const editing = selected === item.id
  const action = useAction()
  return (
    <li className="flow">
      <div className="between">
        <div>
          <b>{item.name}</b>
          <small>
            {categories[item.category]} · najniższa cena z 30 dni (w tym dzisiaj) · {money(item.lowest)}
          </small>
        </div>
        <div className="controls">
          <strong>{money(item.amount)}</strong>
          <Button
            size="sm"
            variant="secondary"
            disabled={action.locked || (!!selected && !editing)}
            onClick={() => {
              action.clearError()
              select(editing ? '' : item.id)
            }}
          >
            {editing ? 'Anuluj' : 'Zmień cenę'}
          </Button>
        </div>
      </div>
      {editing && (
        <SubmitForm
          label="Zapisz cenę"
          action={action}
          submit={(form) => {
            const { id, version } = item
            const amount = minor(value(form, 'amount'))
            if (amount === item.amount) throw new Error('Wpisz inną cenę albo anuluj edycję.')
            const minimum = item.category === 'stay' ? 2 : 1
            if (amount < minimum) throw new Error('Cena musi wynosić przynajmniej ' + money(minimum) + '.')
            const limit = id === 'minute' ? 10_000 : 1_000_000
            if (amount > limit) throw new Error('Cena nie może przekraczać ' + money(limit) + '.')
            action.run(
              (key) => api('setPrice', { id, amount, version }, key),
              'Zapisano cenę · ' + item.name,
              reload,
            )
          }}
        >
          <Price initial={item.amount} label="Nowa cena (zł)" />
          {action.code === 'PRICE_CHANGED' && (
            <Button variant="secondary" onClick={reload}>
              Wczytaj aktualny cennik
            </Button>
          )}
        </SubmitForm>
      )}
    </li>
  )
}

function StaffList() {
  const { data, status, load } = useResource('staff')
  return (
    <Collection
      title="Dostęp do panelu"
      rows={data}
      status={status}
      render={(row) => <AccessRow key={row.id} user={row} done={load} />}
    />
  )
}

function Privacy() {
  const { data, status, load } = useResource('privacyCases')
  const action = useAction()
  const kinds: Record<string, string> = {
    erase: 'Usunięcie',
    restrict: 'Ograniczenie',
    access: 'Dostęp',
    correct: 'Sprostowanie',
  }
  return (
    <>
      <Alert tone="info">
        Symulacja lokalna. Liczby odnoszą się do adresu e-mail z wniosku. Zapisujemy tylko informację o
        przeglądzie i osobę sprawdzającą. Dane pozostają bez zmian. Realizacja wniosku wymaga osobnego
        sprawdzenia tożsamości i okresów przechowywania.
      </Alert>
      {action.feedback}
      <Collection
        title="Wnioski"
        rows={data}
        status={status}
        render={(row) => (
          <li className="between" key={row.id}>
            <div>
              <b>
                {row.email} · {kinds[row.kind]}
              </b>
              <small>Wiadomości kontaktowe do oceny · {row.messageCount}</small>
              <small>Chronione rezerwacje z historią rozliczeń · {row.protectedCount}</small>
            </div>
            {row.status === 'pending' ? (
              <Button
                size="sm"
                disabled={action.locked}
                onClick={() =>
                  action.run(
                    (key) => api('resolveCase', { id: row.id }, key),
                    'Odnotowano przegląd wniosku.',
                    load,
                  )
                }
              >
                Oznacz jako sprawdzony
              </Button>
            ) : (
              <Badge tone="success">Sprawdzony</Badge>
            )}
          </li>
        )}
      />
    </>
  )
}

function Audit() {
  const { data, status } = useResource('audit')
  return (
    <Collection
      title="Ostatnie operacje"
      rows={data}
      status={status}
      render={(row, index) => (
        <li className="between" key={index}>
          <span>
            <b>{row.action}</b>
            <small>
              {stamp(row.at)} · {row.actor}
            </small>
          </span>
          <Badge tone={row.result === 'ok' ? 'success' : 'warning'}>{row.result}</Badge>
        </li>
      )}
    />
  )
}

export function Inbox() {
  const { data, status } = useResource('inbox')
  return (
    <Collection
      title="Wiadomości z formularza"
      rows={data}
      status={status}
      render={(row, index) => (
        <li className="flow" key={index}>
          <div className="between">
            <b>{row.email}</b>
            <span>{stamp(row.at)}</span>
          </div>
          <p>{row.message}</p>
        </li>
      )}
    />
  )
}

function SelectFolio({ due = false }: { due?: boolean }) {
  const { data } = useOperations()
  const rows = data.bookings.filter(
    (b) =>
      !b.closed && ['confirmed', 'checked_in', 'checked_out'].includes(b.status) && (!due || b.balance > 0),
  )
  return (
    <div className="span">
      <Select name="id" label="Otwarty rachunek" required defaultValue="">
        <option value="">{rows.length ? 'Wybierz rachunek' : 'Brak pasujących rachunków'}</option>
        {rows.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} · {b.id} · {money(b.balance)}
          </option>
        ))}
      </Select>
    </div>
  )
}

export function Services() {
  const [tab, choose] = useState('vouchers')
  const { data, status, load } = useResource('services')
  const action = useAction()
  const [block, setBlock] = useState(false)
  const { detail } = useOperations()
  const [voucher, setVoucher] = useState('')
  const [eventId, setEventId] = useState('')
  const selected = data?.events.find((e) => e.id === eventId)
  return (
    <>
      <Tabs
        value={tab}
        onChange={choose}
        options={[
          { value: 'vouchers', label: 'Vouchery' },
          { value: 'events', label: 'Wydarzenia' },
        ]}
      />
      {status}
      {tab === 'vouchers' ? (
        <div className="office-grid">
          <article className="panel-card flow">
            <h2>Wydaj voucher testowy</h2>
            <SubmitForm
              action={action}
              label="Wydaj voucher"
              submit={(form) => {
                const amount = minor(value(form, 'amount'))
                action.run(
                  (key) => api('issueVoucher', { amount }, key),
                  'Wydano voucher.',
                  (row) => {
                    setVoucher(row.code)
                    void load()
                  },
                )
              }}
            >
              <Price label="Wartość (zł)" />
            </SubmitForm>
            <h3>Środki do wykorzystania</h3>
            {!data?.vouchers.length && <p>Brak voucherów.</p>}
            <ul className="lines">
              {data?.vouchers.map((v) => (
                <li className="between" key={v.code}>
                  <span>
                    {v.code}
                    <small>
                      {money(v.remaining)} z {money(v.amount)}
                    </small>
                  </span>
                  {v.remaining > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => setVoucher(v.code)}>
                      Wybierz
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </article>
          <article className="panel-card flow">
            <h2>Rozlicz voucher</h2>
            <SubmitForm
              action={action}
              label="Zastosuj do rachunku"
              submit={(form) => {
                const id = value(form, 'id')
                const amount = minor(value(form, 'amount'))
                action.run(
                  (key) => api('redeemVoucher', { id, amount, code: voucher }, key),
                  'Rozliczono voucher.',
                  () => {
                    void load()
                    detail(id, true)
                  },
                )
              }}
            >
              <Field
                label="Kod vouchera"
                name="code"
                required
                value={voucher}
                onChange={(e) => setVoucher(e.target.value.toUpperCase())}
              />
              <Price />
              <SelectFolio due />
            </SubmitForm>
          </article>
        </div>
      ) : (
        <>
          <article className="panel-card flow">
            <h2>Nowe wydarzenie</h2>
            <SubmitForm
              action={action}
              label="Dodaj wydarzenie"
              submit={(form) => {
                const event = {
                  name: value(form, 'name'),
                  startsAt: dateInput(form, 'startsAt'),
                  capacity: Number(value(form, 'capacity')),
                  price: minor(value(form, 'amount')),
                  ...(block
                    ? { endsAt: dateInput(form, 'endsAt'), spaPlaces: Number(value(form, 'spaPlaces')) }
                    : {}),
                }
                action.run((key) => api('createEvent', event, key), 'Dodano wydarzenie.', load)
              }}
            >
              <Field label="Nazwa" name="name" required maxLength={100} />
              <Field label="Początek (czas urządzenia)" name="startsAt" type="datetime-local" required />
              <Field label="Liczba biletów" type="number" min={1} max={500} required name="capacity" />
              <Price label="Cena biletu (zł)" />
              <div className="span">
                <Checkbox
                  label="Zarezerwuj miejsca w puli Day SPA"
                  checked={block}
                  onChange={(e) => setBlock(e.target.checked)}
                />
              </div>
              {block && (
                <>
                  <Field label="Koniec (czas urządzenia)" name="endsAt" type="datetime-local" required />
                  <Field label="Miejsca Day SPA" name="spaPlaces" type="number" min={1} max={40} required />
                </>
              )}
            </SubmitForm>
          </article>
          <Collection
            title="Bilety"
            rows={data?.events}
            status={null}
            render={(event) => (
              <li key={event.id} className="flow">
                <div className="between">
                  <div>
                    <b>{event.name}</b>
                    <small>
                      {stamp(event.startsAt)}
                      {event.endsAt && ' – ' + stamp(event.endsAt) + ' · miejsca SPA ' + event.spaPlaces}
                    </small>
                  </div>
                  <span>
                    {money(event.price)} · sprzedano {event.sold} z {event.capacity}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={event.sold >= event.capacity}
                    onClick={() => setEventId(event.id)}
                  >
                    Sprzedaj bilety
                  </Button>
                </div>
                {selected?.id === event.id && (
                  <SubmitForm
                    action={action}
                    label="Dopisz do rachunku"
                    submit={(form) => {
                      const id = value(form, 'id')
                      const guests = Number(value(form, 'guests'))
                      action.run(
                        (key) => api('sellTickets', { eventId, id, guests }, key),
                        'Dopisano bilety do rachunku.',
                        () => {
                          void load()
                          detail(id, true)
                        },
                      )
                    }}
                  >
                    <Field
                      label="Liczba biletów"
                      type="number"
                      min={1}
                      max={event.capacity - event.sold}
                      required
                      name="guests"
                      defaultValue={1}
                    />
                    <SelectFolio />
                  </SubmitForm>
                )}
              </li>
            )}
          />
        </>
      )}
    </>
  )
}
