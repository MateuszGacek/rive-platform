import pg, { type PoolClient } from 'pg'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { drizzle } from 'drizzle-orm/node-postgres'
export const local = fileURLToPath(new URL('../../../.local/', import.meta.url))
export const database = process.env.RIVE_DB ?? 'rive_local'
if (!['rive_local', 'rive_test'].includes(database)) throw Error('Unknown local database')
// Never inherit libpq overrides (service files, hostaddr or TLS options) in local processes.
for (const key of Object.keys(process.env)) if (/^PG/i.test(key)) delete process.env[key]
export const config = {
  host: '127.0.0.1',
  port: 55439,
  user: 'rive',
  database,
  password: readFileSync(local + 'postgres-secret', 'utf8'),
  connectionTimeoutMillis: 4000,
}
export const pool = new pg.Pool(config)
export const db = drizzle(pool)
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query("SET LOCAL lock_timeout='6s'")
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
// Ctrl+C may reach the child before the launcher also forwards SIGTERM.
export function closeOnSignal(stop: () => Promise<unknown>) {
  let stopping = false
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      if (stopping) return
      stopping = true
      try {
        await stop()
      } finally {
        await pool.end()
      }
    })
  }
}
export const now = () =>
  database === 'rive_test' && process.env.RIVE_NOW ? new Date(process.env.RIVE_NOW) : new Date()
