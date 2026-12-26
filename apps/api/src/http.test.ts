import assert from 'node:assert/strict'
import { test, after } from 'node:test'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { access, code } from './accounts.js'
import { database, pool } from './db.js'
import { web, panel, origin } from './auth.js'
import type { Inputs, Outputs, Role } from '@rive/shared'
assert.equal(database, 'rive_test')
after(() => pool.end())
function client(source: string) {
  const jar = new Map<string, string>()
  return async <K extends keyof Inputs>(
    op: K,
    body: Inputs[K],
    status: number | number[] = 200,
    key: string = randomUUID(),
  ): Promise<Outputs[K]> => {
    const response = await fetch(origin + '/api/' + op, {
      method: 'POST',
      headers: {
        Origin: source,
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        Cookie: [...jar.values()].join('; '),
      },
      body: JSON.stringify(body),
    })
    for (const line of response.headers.getSetCookie()) {
      assert.match(line, /HttpOnly/i)
      assert.match(line, /SameSite=Strict/i)
      jar.set(line.split('=')[0], line.split(';')[0])
    }
    const data = await response.json()
    assert([status].flat().includes(response.status), op + ' ' + (data.code ?? '') + ' ' + response.status)
    return data
  }
}
async function login(role: Role) {
  const call = client(panel)
  const { email, password } = access()[role]
  await call('login', { email, password })
  await call('dashboard', {}, 401)
  await call('verify', { code: code(role) })
  assert.equal((await call('me', {})).role, role)
  return call
}
const guest = client(web)
const reserve = {
  from: '2027-03-10',
  to: '2027-03-12',
  guests: 2,
  name: 'Lokalny A',
  email: 'a@example.test',
  pool: 'studio',
  method: 'fast',
  terms: 'local-v1',
  total: 100000,
} as const
const id = 'bc45045c-f804-40af-89db-db8fd9c90d02'
test('R01 two independent guest sessions compete for one unit at checkout', async () => {
  const input = { ...reserve, from: '2027-10-10', to: '2027-10-12', email: 'pair@example.test' }
  const clients = [client(web), client(web)]
  const results = await Promise.all(
    clients.map((call, index) => call('guestReserve', { ...input, name: 'Test ' + index }, [200, 409])),
  )
  assert.equal(results.filter((r) => 'code' in r && r.code === 'UNAVAILABLE').length, 1)
  const winner = results.find((r) => 'booking' in r)!
  assert.equal(winner.booking.deposit, 30000)
  assert.equal(winner.booking.status, 'hold')
  const stay = { from: input.from, to: input.to, guests: input.guests }
  const studio = async () =>
    (await guest('availability', stay)).offers.find((o) => o.pool === 'studio')!.available
  assert.equal(await studio(), false)
  await guest('guestCancel', { id: winner.booking.id, token: winner.token })
  assert.equal(await studio(), true)
})
test('R07 denies wrong origins, hidden actions, cross-booking, staff role escalation, revoked sessions', async () => {
  await client('https://outside.invalid')('availability', reserve, 403)
  await guest('dashboard', {}, 403)
  const unauthorized = client(panel)
  await unauthorized('verify', { code: '000000' }, 401)
  await unauthorized('staff', {}, 401)
  await unauthorized('login', { email: 'reception@example.invalid', password: 'invalid' }, 401)
  const admin = await login('admin')
  const marketing = await login('marketing')
  const reception = await login('reception')
  const housekeeping = await login('housekeeping')
  await marketing('dashboard', {}, 403)
  await marketing('catalog', {}, 403)
  await reception('setPrice', { id: 'studio', amount: 1, version: 1 }, 403)
  await reception('eventPages', {}, 403)
  assert((await reception('catalog', {})).items.some((i) => i.category === 'pos'))
  await marketing('calendar', { from: '2027-02-10' }, 403)
  await reception('marketingSummary', {}, 403)
  assert.equal((await reception('calendar', { from: '2027-02-10' })).days.length, 14)
  await marketing('report', {}, 403)
  await marketing('staff', {}, 403)
  await marketing('privacyCases', {}, 403)
  await marketing('inbox', {}, 403)
  await housekeeping('roomStatus', { roomId: 'A01', blockedUntil: null }, 403)
  await housekeeping('dashboard', {}, 403)
  const rooms = await housekeeping('rooms', {})
  assert(!('name' in rooms[0]))
  await housekeeping('roomStatus', { roomId: 'A01', status: 'cleaning' })
  await housekeeping('roomStatus', { roomId: 'A01', status: 'ready' })
  const staff = await admin('staff', {})
  const role = staff.find((p) => p.role === 'housekeeping')!
  await reception('setAccess', { id: role.id, active: false }, 403)
  await admin('setAccess', { id: role.id, active: false })
  await housekeeping('rooms', {}, 401)
  await admin('setAccess', { id: role.id, active: true })
  await housekeeping('rooms', {}, 401)
  await reception('report', {}, 403)
  const key = randomUUID()
  const [a, b] = await Promise.all([
    guest('guestReserve', reserve, 200, key),
    guest('guestReserve', reserve, 200, key),
  ])
  assert.equal(a.booking.id, b.booking.id)
  assert.equal(a.token, b.token)
  await guest('guestReserve', { ...reserve, total: 1 }, 409, key)
  const link = { id: a.booking.id, token: a.token }
  await guest('guestBooking', { ...link, id }, 403)
  assert(!('entries' in a.booking))
  for (let i = 0; i < 2; i++) assert.equal((await guest('guestPayment', link)).paid, 30000)
  await reception('reschedule', { id: link.id, from: '2027-04-04', to: '2027-04-07', total: 150000 })
  const changed = await guest('guestBooking', link)
  assert.equal(changed.original?.total, 100000)
  assert.equal(changed.total, 150000)
  await reception('revokeLink', { id: link.id })
  await guest('guestBooking', link, 403)
  await guest('guestReserve', reserve, 403, key)
  const audit = JSON.stringify(await admin('audit', {}))
  assert(
    !audit.includes(a.token) && !audit.includes(reserve.email) && !audit.includes(access().admin.password),
  )
  const spec = await (await fetch(origin + '/api/openapi.json')).json()
  assert(spec.paths['/api/guestReserve'].post.requestBody.content['application/json'].schema)
  assert(!spec.paths['/api/expire'])
  await reception('logout', {})
  await reception('dashboard', {}, 401)
})
test('C02–C06 consent suppression, CMS conflict, rights, price and document history', async () => {
  const editor = await login('marketing')
  const admin = await login('admin')
  const initial = await editor('cms', {})
  const updated = { ...initial, title: 'Leśne studio', photo: 'forest' as const }
  await editor('publish', updated)
  await editor('publish', updated, 409)
  assert.equal((await (await fetch(web + '/published.json')).json()).title, updated.title)
  const email = reserve.email
  assert.equal((await pool.query('select 1 from consents')).rowCount, 0)
  const consent = await guest('subscribe', { email, consent: true })
  await guest('unsubscribe', consent)
  const queued = await pool.query(
    'select status,policy,origin,withdrawn_at from consents join campaign_queue on consent=digest',
  )
  assert.equal(queued.rows[0].status, 'suppressed')
  assert(queued.rows[0].withdrawn_at)
  await guest('contact', { email, message: 'Test skrzynki' })
  assert.equal((await admin('inbox', {}))[0].message, 'Test skrzynki')
  assert.deepEqual(await editor('marketingSummary', {}), { confirmed: 1, inquiries: 1 })
  await guest('privacyRequest', { email, kind: 'erase' })
  const entry = (await admin('privacyCases', {}))[0]
  assert.equal(entry.messageCount, 1)
  assert.equal(entry.protectedCount, 1)
  await editor('resolveCase', { id: entry.id }, 403)
  await admin('resolveCase', { id: entry.id })
  await admin('resolveCase', { id: entry.id }, 409)
  assert.equal((await pool.query('select 1 from bookings where email=$1', [email])).rowCount, 1)
  assert.equal((await admin('privacyCases', {}))[0].status, 'reviewed')
  const closed = '6a7c535a-56ab-4b46-8c76-04db6d2fd0ef'
  await admin('closeFolio', { id: closed })
  const receipt = await admin('receipt', { id: closed, kind: 'consumer' })
  assert.equal(receipt.total, 150000)
  assert.deepEqual(await admin('receipt', { id: closed, kind: 'consumer' }), receipt)
  await admin('receipt', { id: closed, kind: 'business' }, 409)
  const invoiceStay = await admin('reserve', {
    pool: 'apartament',
    from: '2027-09-10',
    to: '2027-09-11',
    name: 'Pobyt testowy',
    guests: 1,
    method: 'phone',
    phone: '000000000',
  })
  await admin('payment', {
    id: invoiceStay.id,
    method: 'card',
    amount: invoiceStay.total,
    reference: 'card-test-b2b',
  })
  await admin('closeFolio', { id: invoiceStay.id })
  const invoice = await admin('receipt', { id: invoiceStay.id, kind: 'business' })
  assert.equal(invoice.kind, 'business')
  assert.equal(invoice.total, invoiceStay.total)
  assert.notEqual(invoice.number, receipt.number)
  const db = await pool.connect()
  try {
    await db.query('begin')
    await db.query("update room_types set nightly=43000 where id='studio'")
    await db.query("update room_types set nightly=56000 where id='studio'")
    const history = await db.query(
      "select min(nightly) as low from catalog_history where pool='studio' and at>=now()-interval '30 days'",
    )
    assert.equal(history.rows[0].low, 43000)
  } finally {
    await db.query('rollback')
    db.release()
  }
})
test('R06 event and voucher writes transact with the folio, reject replay and concurrent oversale', async () => {
  const admin = await login('admin')
  const voucher = await admin('issueVoucher', { amount: 20000 })
  const key = randomUUID()
  const use = { id, amount: 4000, code: voucher.code }
  await admin('redeemVoucher', use, 200, key)
  await admin('redeemVoucher', use, 200, key)
  await admin('redeemVoucher', { ...use, amount: 18000 }, 409)
  await admin('payment', { id, method: 'voucher', amount: 1, reference: 'test' }, 400)
  await admin('charge', { id, category: 'event', amount: 1, label: 'Test', reference: 'test' }, 400)
  const day = '2027-03-19'
  assert((await guest('spaAvailability', { day })).available)
  await admin('createEvent', {
    name: 'Spotkanie',
    startsAt: day + 'T09:00:00Z',
    endsAt: day + 'T20:00:00Z',
    capacity: 2,
    price: 2000,
    spaPlaces: 40,
  })
  assert(!(await guest('spaAvailability', { day })).available)
  const services = await admin('services', {})
  assert.equal(services.vouchers[0].remaining, 16000)
  const editor = await login('marketing')
  const event = (await editor('eventPages', {})).events[0]
  assert.equal(event.published, false)
  const content = { id: event.id, version: 0, description: 'Test programu', published: true }
  const published = async () => (await (await fetch(web + '/published.json')).json()).events
  assert.deepEqual(await published(), [])
  await editor('publishEvent', content)
  await editor('publishEvent', content, 409)
  assert.deepEqual(await published(), [
    { name: event.name, description: content.description, startsAt: event.startsAt, price: event.price },
  ])
  await editor('publishEvent', { ...content, version: 1, published: false })
  assert.deepEqual(await published(), [])
  const sale = { eventId: services.events[0].id, id, guests: 2 }
  const responses = await Promise.all([1, 2].map(() => admin('sellTickets', sale, [200, 409])))
  assert.equal(responses.filter((r) => 'ok' in r && r.ok).length, 1)
  assert.equal(responses.filter((r) => 'code' in r && r.code === 'TICKETS').length, 1)
  assert.equal((await admin('services', {})).events[0].sold, 2)
  const booking = await admin('booking', { id })
  assert.equal(booking.balance, 150000)
  assert.equal(booking.entries.filter((e) => e.category === 'voucher').length, 1)
  await admin('saveShift', { start: '2027-02-08T22:30:00Z', end: '2027-02-09T01:00:00Z' })
  const shift = (await admin('shifts', {}))[0]
  await admin('saveShift', { ...shift, end: '2027-02-09T02:00:00Z' })
  await admin('startShift', {})
  await admin('startShift', {}, 409)
  assert.equal((await admin('shifts', {})).length, 2)
})
test('R02 worker restart consumes overdue holds once and keeps payment history', async () => {
  const hold = await guest('guestReserve', { ...reserve, from: '2027-05-01', to: '2027-05-03' })
  const later = await guest('guestReserve', { ...reserve, from: '2027-05-04', to: '2027-05-06' })
  // Stagger the synthetic deadlines so each process must consume its own job.
  await pool.query("update bookings set expires_at='2027-02-10T15:00:00Z' where id=$1", [later.booking.id])
  const payments = await pool.query("select count(*) from folio_entries where kind='payment'")
  for (const [hour, target] of [
    ['14', hold.booking.id],
    ['16', later.booking.id],
  ]) {
    const child = spawn(process.execPath, ['--import', 'tsx', 'dist/worker.js'], {
      env: { ...process.env, RIVE_NOW: '2027-02-10T' + hour + ':00:00Z' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    try {
      await once(child.stdout, 'data', { signal: AbortSignal.timeout(12000) })
      for (let i = 0; i < 80; i++) {
        if ((await pool.query("select id from bookings where id=$1 and status='expired'", [target])).rowCount)
          break
        await delay(100)
      }
      assert.equal(
        (await pool.query('select status from bookings where id=$1', [target])).rows[0].status,
        'expired',
      )
      if (hour === '14')
        assert.equal(
          (await guest('guestBooking', { id: later.booking.id, token: later.token })).status,
          'hold',
        )
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, 'exit')
        child.kill('SIGTERM')
        await exited
      }
    }
  }
  assert.deepEqual(
    (await pool.query("select count(*) from folio_entries where kind='payment'")).rows,
    payments.rows,
  )
  assert.deepEqual(
    (await pool.query("select result from audit_log where action='expire' order by seq")).rows,
    [{ result: '1' }, { result: '1' }],
  )
})
