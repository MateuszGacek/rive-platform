import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { pgEnv, local, verifyCluster, clusterGuard } from './database.mjs'
import { rmSync } from 'node:fs'
verifyCluster()
const candidate = 'rive_verify_' + randomUUID().replaceAll('-', '')
const file = local + candidate + '.dump'
const command = (bin, ...args) => execFileSync(bin, args, { encoding: 'utf8', env: pgEnv() })
const sql = (database, query) => command('psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-d', database, '-c', query)
const compare = `select (select count(*) from bookings), (select count(*) from booking_terms),
(select count(*) from folio_entries), (select count(*) from staff),
(select md5(string_agg(to_jsonb(b)::text,',' order by b.id)) from bookings b),
(select md5(string_agg(to_jsonb(f)::text,',' order by f.id)) from folio_entries f),
(select sum(amount) from folio_entries where kind='payment'),
(select sum(amount) from folio_entries where kind='charge'),
(select count(*) from publications), (select count(*) from schema_migrations),
(select md5(string_agg(to_jsonb(t)::text,',' order by t.id)) from booking_terms t),
(select md5(string_agg(to_jsonb(t)::text,',' order by t.id,t.version)) from catalog_prices t),
(select count(*) from product_sales), (select count(*) from event_pages),
(select count(*) from simulated_receipts)`
const start = performance.now()
const expected = sql('rive_test', compare)
assert(Number(expected.split('|')[0]) >= 3)
let created = false
try {
  command('pg_dump', '--no-owner', '--format=custom', '-d', 'rive_test', '--file', file)
  command('createdb', candidate)
  created = true
  sql(candidate, clusterGuard(candidate))
  command('pg_restore', '--exit-on-error', '--single-transaction', '--no-owner', '-d', candidate, file)
  assert.equal(sql(candidate, compare), expected)
  sql(candidate, 'alter table bookings add column recovery_probe boolean not null default false')
  assert.equal(sql(candidate, 'select bool_and(not recovery_probe) from bookings').trim(), 't')
  sql(candidate, 'alter table bookings drop column recovery_probe')
  assert.equal(sql(candidate, compare), expected)
  console.log('R10 verified', expected.trim(), 'elapsed ms', Math.round(performance.now() - start))
} finally {
  // Only the fresh verification database created above can be removed.
  try {
    if (created) {
      sql(candidate, clusterGuard(candidate))
      command('dropdb', candidate)
    }
  } finally {
    rmSync(file, { force: true })
  }
}
