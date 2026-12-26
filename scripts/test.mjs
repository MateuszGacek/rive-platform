import { execFileSync, spawn } from 'node:child_process'
import { cpSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { clusterGuard, init, local, pgEnv } from './database.mjs'
import { requireFreePorts } from './ports.mjs'
import { once } from 'node:events'
await requireFreePorts([3101, 4322, 5174])
init()
const env = { ...process.env, RIVE_DB: 'rive_test', RIVE_NOW: '2027-02-10T11:00:00Z' }
const run = (bin, args) => execFileSync(bin, args, { env, stdio: 'inherit' })
const api = (...args) => run('pnpm', ['--filter', '@rive/api', ...args])
cpSync('apps/web/dist', local + 'test-web', { recursive: true })
api('migrate')
// Fixed name and isolated cluster. Never reset a caller-provided database.
execFileSync(
  'psql',
  [
    '-X',
    '-v',
    'ON_ERROR_STOP=1',
    '-d',
    'rive_test',
    '-c',
    `BEGIN;
${clusterGuard('rive_test')}
CREATE TEMP TABLE initial_publication ON COMMIT DROP AS SELECT * FROM publications WHERE version=1;
TRUNCATE TABLE publications,product_sales,catalog_prices,"user",staff,room_types,bookings,spa_tariff,spa_limits,events,commands,audit_log,consents,rights_requests,messages,catalog_history,session,verification CASCADE;
INSERT INTO publications SELECT * FROM initial_publication;
COMMIT;`,
  ],
  { env: pgEnv(), stdio: 'pipe' },
)
api('seed')
api('exec', 'tsx', '--test', 'src/core/core.test.ts')
const children = []
async function launch(name, ...args) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'dist/' + name + '.js', ...args], {
    env,
    stdio: 'inherit',
    cwd: 'apps/api',
  })
  children.push(child)
  const port = name === 'main' ? 3101 : args[0] === 'web' ? 4322 : 5174
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw Error('Failed to launch ' + name)
    const result = await fetch('http://127.0.0.1:' + port + (name === 'main' ? '/api/health' : '/')).catch(
      () => null,
    )
    if (result?.ok) return child
    await delay(120)
  }
  throw Error('Timed out launching ' + name)
}
async function stop(child) {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    await exited
  }
}
try {
  const server = await launch('main')
  await launch('static', 'web')
  await launch('static', 'panel')
  api('exec', 'tsx', '--test', 'src/http.test.ts')
  run('pnpm', ['exec', 'playwright', 'test', '--grep-invert', 'outage|reconnect'])
  await stop(server)
  run('pnpm', ['exec', 'playwright', 'test', '--grep', 'outage'])
  await launch('main')
  run('pnpm', ['exec', 'playwright', 'test', '--grep', 'reconnect'])
  run('node', ['scripts/recovery.mjs'])
} finally {
  await Promise.all(children.map(stop))
}
