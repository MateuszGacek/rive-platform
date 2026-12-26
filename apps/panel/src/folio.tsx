import { useState } from 'react'
import { api, type Booking, type CoreInputs, type Entry, type Outputs } from '@rive/shared'
import { Alert, Badge, Button, Checkbox, Field, Select } from '@rive/shared/ui'
import { Price, SubmitForm, useAction, useResource } from './desk'
import { categories, entryTitle, kinds, minor, money, stamp, value } from './format'

type FormKind = 'charge' | 'payment' | 'allocate' | 'correct' | 'receipt' | 'close'
type Operation = { kind: FormKind; original?: Entry }
const titles = {
  charge: 'Dodaj pozycję',
  payment: 'Przyjmij wpłatę',
  allocate: 'Zapisz podział',
  correct: 'Zapisz korektę',
  receipt: 'Symuluj wystawienie',
  close: 'Zamknij rachunek',
}

export function History({
  entries,
  choose,
  closed = false,
}: {
  entries: Entry[]
  choose?: (op: Operation) => void
  closed?: boolean
}) {
  if (!entries.length) return <p className="empty">Brak operacji do wyświetlenia.</p>
  return (
    <ul className="lines">
      {entries.map((e) => {
        const index = entries.findIndex((original) => original.id === e.originalId)
        const reduction = e.kind === 'correction' || e.kind === 'refund'
        return (
          <li className="entry" key={e.id}>
            <div className="between">
              <b>
                {kinds[e.kind]} · {entryTitle(e)}
              </b>
              <strong>{money(reduction ? -e.amount : e.amount)}</strong>
            </div>
            <small>
              {[e.payer, categories[e.category] ?? e.category, stamp(e.at)].filter(Boolean).join(' · ')}
            </small>
            {e.reason && <span>{e.reason}</span>}
            <details>
              <summary>Identyfikatory i autor</summary>
              <small>Wpis · {e.id}</small>
              <small>Autor · {e.actor}</small>
              {e.reference && <small>Referencja · {e.reference}</small>}
              {e.originalId && (
                <small>
                  Oryginał · {index >= 0 ? entryTitle(entries[index]) + ' · ' : ''}
                  {e.originalId}
                </small>
              )}
            </details>
            {choose && !e.originalId && (
              <div className="controls">
                {!closed && (
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => choose({ kind: 'allocate', original: e })}
                  >
                    Podziel
                  </Button>
                )}
                {e.category !== 'voucher' && (
                  <Button
                    variant="tertiary"
                    size="sm"
                    onClick={() => choose({ kind: 'correct', original: e })}
                  >
                    {e.kind === 'payment' ? 'Zwróć wpłatę' : 'Skoryguj'}
                  </Button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function PosPayment({ payment, change }: { payment: string; change: (method: string) => void }) {
  return (
    <Select
      label="Zapłata w gastronomii"
      name="paid"
      value={payment}
      onChange={(event) => change(event.target.value)}
    >
      <option value="">Na koniec pobytu</option>
      <option value="cash">Gotówka teraz</option>
      <option value="card">Karta teraz</option>
    </Select>
  )
}

function ProductSale({ booking, close }: { booking: Booking; close: () => void }) {
  const { data, status, load } = useResource('catalog')
  const [payment, setPayment] = useState('')
  const [id, select] = useState('')
  const [count, change] = useState('1')
  const [payer, setPayer] = useState(booking.name)
  const quantity = Number(count)
  const products = data?.items.filter((item) => item.category === 'pos') ?? []
  const product = products.find((item) => item.id === id)
  const action = useAction()
  function refreshPrices() {
    action.clearError()
    select('')
    void load()
  }
  function save(form: FormData) {
    if (!product) throw new Error('Najpierw wybierz produkt.')
    const paid = (payment || undefined) as CoreInputs['sellProduct']['paid']
    const input = {
      id: booking.id,
      productId: product.id,
      version: product.version,
      quantity,
      payer: value(form, 'payer'),
      paid,
    }
    action.run(
      (key) => api('sellProduct', { ...input, reference: key }, key),
      paid ? 'Zapisano sprzedaż i wpłatę.' : 'Dodano produkt do rachunku.',
      close,
    )
  }
  return (
    <section className="flow item-editor">
      <div className="between">
        <h3>Gastronomia</h3>
        <Button variant="tertiary" size="sm" disabled={action.locked} onClick={close}>
          Wróć do rachunku
        </Button>
      </div>
      {status ||
        (!products.length ? (
          <p>Brak produktów gastronomicznych w cenniku.</p>
        ) : (
          <SubmitForm action={action} label="Dodaj do rachunku" submit={save}>
            <Select
              label="Produkt i cena"
              name="productId"
              value={id}
              onChange={(e) => select(e.target.value)}
              required
            >
              <option value="">Wybierz produkt</option>
              {products.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {money(item.amount)}
                </option>
              ))}
            </Select>
            <Field
              type="number"
              label="Liczba sztuk"
              name="quantity"
              min={1}
              max={100}
              value={count}
              onChange={(e) => change(e.target.value)}
              required
            />
            <Field
              label="Płatnik"
              name="payer"
              value={payer}
              onChange={(event) => setPayer(event.target.value)}
              maxLength={120}
              required
            />
            <PosPayment payment={payment} change={setPayment} />
            {payment === 'card' && (
              <div className="span">
                <Checkbox
                  key={[id, count, payer].join(':')}
                  label="Potwierdzam wynik na testowym terminalu"
                  required
                />
              </div>
            )}
            <div className="span between">
              <output>
                {product && Number.isInteger(quantity) && quantity >= 1 && quantity <= 100
                  ? 'Suma · ' + money(product.amount * quantity)
                  : 'Wybierz produkt i liczbę sztuk'}
              </output>
              <Button size="sm" variant="secondary" onClick={refreshPrices}>
                Wczytaj aktualny cennik
              </Button>
            </div>
          </SubmitForm>
        ))}
    </section>
  )
}

function FolioForm({
  operation,
  booking: b,
  close,
}: {
  operation: Operation
  booking: Booking
  close: () => void
}) {
  const { kind, original } = operation
  const [category, setCategory] = useState<CoreInputs['charge']['category']>('pos')
  const [receipt, setReceipt] = useState<Outputs['receipt']>()
  const [payType, setPayType] = useState('cash')
  const [instant, setInstant] = useState('')
  const action = useAction()
  const deposit = b.status === 'hold' || b.status === 'expired'
  const id = b.id
  function save(form: FormData) {
    const complete = () => close()
    const amount = form.has('amount') ? minor(value(form, 'amount')) : 0
    const payer = value(form, 'payer')
    const label = value(form, 'label')
    const submitted = value(form, 'reference')
    const reason = value(form, 'reason')
    switch (kind) {
      case 'charge': {
        const paid = (instant || undefined) as CoreInputs['charge']['paid']
        action.run(
          (key) => api('charge', { id, amount, payer, label, category, reference: key, paid }, key),
          'Zapisano pozycję rachunku.',
          complete,
        )
        break
      }
      case 'payment': {
        const method = (deposit ? b.method : payType) as CoreInputs['payment']['method']
        const restore = form.has('restore')
        action.run(
          (key) => api('payment', { id, amount, payer, method, reference: submitted || key, restore }, key),
          'Zarejestrowano wpłatę.',
          complete,
        )
        break
      }
      case 'allocate':
        action.run(
          (key) => api('allocate', { id, originalId: original!.id, payer, amount }, key),
          'Zapisano nowy podział.',
          complete,
        )
        break
      case 'correct':
        action.run(
          (key) => api('correct', { id, originalId: original!.id, reason, amount, reference: key }, key),
          'Zapisano korektę powiązaną z oryginałem.',
          complete,
        )
        break
      case 'close':
        action.run((key) => api('closeFolio', { id }, key), 'Zamknięto rachunek.', complete)
        break
      case 'receipt': {
        const documentType = value(form, 'kind') as 'consumer' | 'business'
        action.run(
          (key) => api('receipt', { id, kind: documentType }, key),
          'Utworzono dokument testowy.',
          setReceipt,
        )
      }
    }
  }
  return (
    <section className="flow item-editor">
      <div className="between">
        <h3>{titles[kind]}</h3>
        <Button variant="tertiary" size="sm" disabled={action.locked} onClick={close}>
          Wróć do rachunku
        </Button>
      </div>
      {original && (
        <p>
          {entryTitle(original)} · {money(original.amount)} · {original.payer}
        </p>
      )}
      {receipt ? (
        <Alert tone="success">
          Dokument testowy {receipt.number} · {money(receipt.total)} ·{' '}
          {receipt.kind === 'consumer' ? 'konsument' : 'firma'}
        </Alert>
      ) : (
        <SubmitForm action={action} label={titles[kind]} destructive={kind === 'correct'} submit={save}>
          {kind === 'close' && (
            <div className="span">
              <Checkbox label="Potwierdzam rozliczenie wszystkich uczestników" required />
            </div>
          )}
          {kind === 'receipt' && (
            <>
              <div className="span">
                <Alert tone="info">Lokalna symulacja bez skutków fiskalnych.</Alert>
              </div>
              <Select name="kind" label="Odbiorca">
                <option value="consumer">Konsument</option>
                <option value="business">Firma</option>
              </Select>
            </>
          )}
          {kind === 'charge' && (
            <>
              <Field label="Nazwa pozycji" name="label" required maxLength={120} />
              <Select
                name="category"
                label="Kategoria"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value as typeof category)
                  setInstant('')
                }}
              >
                {['pos', 'massage', 'spa', 'breakfast', 'other'].map((key) => (
                  <option key={key} value={key}>
                    {categories[key]}
                  </option>
                ))}
              </Select>
              {category === 'pos' && <PosPayment payment={instant} change={setInstant} />}
            </>
          )}
          {kind === 'payment' && (
            <>
              {deposit ? (
                <div className="span">
                  <Alert tone="info">
                    Zaliczka · {money(b.deposit)} · {categories[b.method]}
                  </Alert>
                  {b.status === 'expired' && b.method === 'transfer' && (
                    <Checkbox name="restore" label="Spróbuj przywrócić rezerwację po sprawdzeniu przelewu" />
                  )}
                </div>
              ) : (
                <Select
                  label="Metoda wpłaty"
                  name="method"
                  value={payType}
                  onChange={(e) => setPayType(e.target.value)}
                >
                  <option value="cash">Gotówka</option>
                  <option value="card">Karta</option>
                  <option value="transfer">Przelew</option>
                </Select>
              )}
              <Field
                label="Identyfikator wpłaty (opcjonalny)"
                name="reference"
                maxLength={120}
                pattern="[a-zA-Z0-9._:\-]+"
              />
            </>
          )}
          {['allocate', 'charge', 'payment'].includes(kind) && (
            <Field
              label={kind === 'allocate' ? 'Przypisz do osoby' : 'Płatnik'}
              name="payer"
              required
              maxLength={120}
              defaultValue={kind === 'allocate' ? '' : b.name}
            />
          )}
          {kind === 'allocate' && (
            <small className="span">
              Wpisana część trafi do wskazanej osoby. Reszta obciąży pierwotnego płatnika. Ten podział zastąpi
              poprzedni.
            </small>
          )}
          {kind === 'correct' && (
            <>
              <Field label="Powód korekty" name="reason" required minLength={3} maxLength={256} />
              <small className="span">
                Podaj kwotę zmniejszenia {original?.kind === 'payment' ? 'wpłaty' : 'należności'}. Oryginał
                pozostanie w historii.{b.closed ? ' Rachunek ponownie się otworzy.' : ''}
              </small>
            </>
          )}
          {!['receipt', 'close'].includes(kind) && (
            <Price initial={kind === 'payment' ? (deposit ? b.deposit : b.balance) : undefined} />
          )}
          {(instant === 'card' || payType === 'card') && (
            <div className="span">
              <Checkbox label="Potwierdzam wynik na testowym terminalu" required />
            </div>
          )}
        </SubmitForm>
      )}
    </section>
  )
}

export function Folio({ booking: b }: { booking: Booking }) {
  const [operation, choose] = useState<Operation | { kind: 'product' }>()
  const active = !b.closed && ['confirmed', 'checked_in', 'checked_out'].includes(b.status)
  const deposit = ['hold', 'expired'].includes(b.status) && b.deposit > 0
  const settled = Object.values(b.balances).every((x) => x === 0) && b.balance === 0
  const ready =
    settled &&
    !b.closed &&
    (active || ['cancelled', 'exception'].includes(b.status)) &&
    (b.pool !== 'spa' || ['checked_out', 'cancelled'].includes(b.status))
  return (
    <div className="flow">
      <div className="between">
        <b>Rachunek {b.id}</b>
        <Badge tone={b.closed ? 'neutral' : 'info'}>{b.closed ? 'Zamknięty' : 'Otwarty'}</Badge>
      </div>
      <div className="facts">
        <span>
          Pozycje<b>{money(b.sales)}</b>
        </span>
        <span>
          Wpłaty<b>{money(b.paid)}</b>
        </span>
        <span>
          {b.balance < 0 ? 'Nadpłata' : 'Do zapłaty'}
          <b>{money(Math.abs(b.balance))}</b>
        </span>
      </div>
      {Object.keys(b.balances).length > 1 && (
        <div>
          <h3>Saldo uczestników</h3>
          {Object.entries(b.balances).map(([name, n]) => (
            <div key={name} className="between">
              <span>{name}</span>
              <b>
                {n < 0 ? 'Zwrot ' : ''}
                {money(Math.abs(n))}
              </b>
            </div>
          ))}
        </div>
      )}
      {operation?.kind === 'product' ? (
        <ProductSale booking={b} close={() => choose(undefined)} />
      ) : operation ? (
        <FolioForm operation={operation} booking={b} close={() => choose(undefined)} />
      ) : (
        <>
          <div className="controls">
            {active && (
              <Button variant="secondary" onClick={() => choose({ kind: 'charge' })}>
                Dodaj pozycję
              </Button>
            )}
            {active && (
              <Button variant="secondary" onClick={() => choose({ kind: 'product' })}>
                Gastronomia
              </Button>
            )}
            {((active && b.balance > 0) || deposit) && (
              <Button onClick={() => choose({ kind: 'payment' })}>
                {deposit ? 'Potwierdź zaliczkę' : 'Przyjmij wpłatę'}
              </Button>
            )}
            {ready && <Button onClick={() => choose({ kind: 'close' })}>Zamknij rachunek</Button>}
            {b.closed && (
              <Button variant="secondary" onClick={() => choose({ kind: 'receipt' })}>
                Dokument testowy
              </Button>
            )}
          </div>
          <h3>Historia rachunku</h3>
          <History entries={b.entries} choose={choose} closed={b.closed} />
        </>
      )}
    </div>
  )
}
