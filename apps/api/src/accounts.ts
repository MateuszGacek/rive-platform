import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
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
type Account = { email: string; password: string }
export function access(): Record<string, Account> {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
}
export async function provision() {
  const saved = access()
  const persist = () => {
    writeFileSync(path + '.new', JSON.stringify(saved, null, 2), {
      mode: 0o600,
    })
    renameSync(path + '.new', path)
  }
  for (const [role, name] of Object.entries(accounts)) {
    const email = role + '@example.invalid'
    const password = saved[role]?.password || randomBytes(20).toString('base64url')
    const prior = await pool.query('select id from "user" where email=$1', [email])
    saved[role] = { email, password }
    persist()
    if (!prior.rowCount) {
      const result = await auth.api.signUpEmail({
        body: { name, email, password },
        headers: new Headers({ origin: panel }),
        asResponse: true,
      })
      if (!result.ok) throw Error('Account provisioning failed: ' + role)
      await pool.query('delete from session where "userId"=(select id from "user" where email=$1)', [email])
    }
    await pool.query(
      'insert into staff(id,role) select id,$1 from "user" where email=$2 on conflict(id) do nothing',
      [role, email],
    )
  }
}
