import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { URI } from 'otpauth'
import { database, local, pool } from './db.js'
import { auth, panel } from './auth.js'
import type { Role } from '@rive/shared'
const accounts: Record<Role, string> = {
  admin: 'Administrator',
  reception: 'Recepcja',
  marketing: 'Marketing',
  housekeeping: 'Serwis pokoi',
}
const path = local + (database === 'rive_local' ? 'access' : 'test-access') + '.json'
type Account = { email: string; password: string; uri: string }
export function access(): Record<string, Account> {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
}
export function code(role: string) {
  const account = access()[role]
  if (!account) throw Error('Wybierz reception, admin, housekeeping lub marketing po uruchomieniu setup.')
  return URI.parse(account.uri).generate()
}
export async function provision() {
  const saved = access()
  const persist = () => {
    writeFileSync(path + '.new', JSON.stringify(saved, null, 2), { mode: 0o600 })
    renameSync(path + '.new', path)
  }
  for (const [role, name] of Object.entries(accounts)) {
    const email = role + '@example.invalid'
    const password = saved[role]?.password || randomBytes(20).toString('base64url')
    const prior = (await pool.query('select id,"twoFactorEnabled" from "user" where email=$1', [email]))
      .rows[0]
    if (prior?.twoFactorEnabled && !saved[role]?.uri) throw Error('Missing local authenticator for ' + role)
    if (!prior?.twoFactorEnabled) {
      saved[role] = { email, password, uri: '' }
      persist()
      const headers = new Headers({ origin: panel })
      const signIn = prior
        ? await auth.api.signInEmail({ body: { email, password }, headers, asResponse: true })
        : await auth.api.signUpEmail({ body: { name, email, password }, headers, asResponse: true })
      if (!signIn.ok) throw Error('Account provisioning failed: ' + role)
      headers.set(
        'cookie',
        signIn.headers
          .getSetCookie()
          .map((c) => c.split(';')[0])
          .join('; '),
      )
      const enrollment = await auth.api.enableTwoFactor({ body: { password }, headers })
      if (enrollment.method !== 'totp') throw Error('Missing TOTP')
      saved[role] = { email, password, uri: enrollment.totpURI }
      persist()
      await auth.api.verifyTOTP({ body: { code: code(role) }, headers })
      await pool.query('delete from session where "userId"=(select id from "user" where email=$1)', [email])
    }
    await pool.query(
      'insert into staff(id,role) select id,$1 from "user" where email=$2 and "twoFactorEnabled" on conflict(id) do nothing',
      [role, email],
    )
  }
}
