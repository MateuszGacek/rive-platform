import { betterAuth } from 'better-auth'
import { readFileSync } from 'node:fs'
import { pool, local, database } from './db.js'
export const panel = 'http://127.0.0.1:' + (database === 'rive_test' ? 5174 : 5173)
export const web = 'http://127.0.0.1:' + (database === 'rive_test' ? 4322 : 4321)
export const origin = 'http://127.0.0.1:' + (database === 'rive_test' ? 3101 : 3100)
export const auth = betterAuth({
  database: pool,
  baseURL: origin,
  secret: readFileSync(local + 'auth-secret', 'utf8'),
  trustedOrigins: [panel],
  appName: 'rivé local',
  emailAndPassword: { enabled: true, minPasswordLength: 12 },
  session: { expiresIn: 8 * 3600, updateAge: 3600, freshAge: 900 },
  advanced: {
    cookiePrefix: database,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'strict',
      path: '/api',
    },
  },
  telemetry: { enabled: false },
  logger: { disabled: true },
})
// Only login and logout are reachable from the panel.
export const authPaths = { login: '/sign-in/email', logout: '/sign-out' }
export async function identity(path: string, body: unknown, cookie: string) {
  const headers = new Headers({
    origin: panel,
    'content-type': 'application/json',
    cookie,
  })
  return auth.handler(
    new Request(origin + '/api/auth' + path, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
  )
}
