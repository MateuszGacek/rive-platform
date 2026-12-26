import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { realpathSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
export const local = fileURLToPath(new URL('../.local/', import.meta.url))
const data = local + 'postgres'
const run = (bin, args, env = cleanEnv()) =>
  execFileSync(bin, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
function cleanEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/i.test(key)))
}
export function clusterGuard(database) {
  if (!/^(postgres|rive_test|rive_verify_[a-f0-9]{32})$/.test(database)) throw Error('Unexpected database')
  const path = realpathSync(data).replaceAll("'", "''")
  return `DO $$ BEGIN
 IF current_database() <> '${database}' OR current_setting('data_directory') <> '${path}' THEN
 RAISE EXCEPTION 'This is not the isolated rivé cluster';
 END IF;
 END $$;`
}
export function verifyCluster() {
  run('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-d', 'postgres', '-c', clusterGuard('postgres')], pgEnv())
}
export function init() {
  mkdirSync(local, { recursive: true, mode: 0o700 })
  for (const file of ['postgres-secret', 'auth-secret']) {
    if (!existsSync(local + file))
      writeFileSync(local + file, randomBytes(40).toString('base64url'), { flag: 'wx', mode: 0o600 })
  }
  if (!existsSync(data + '/PG_VERSION'))
    run('initdb', [
      '-D',
      data,
      '--username=rive',
      '--encoding=UTF8',
      '--locale=C',
      '--auth=scram-sha-256',
      '--pwfile=' + local + 'postgres-secret',
    ])
  const args = ['-D', data]
  if (!existsSync(data + '/postmaster.pid'))
    run('pg_ctl', [...args, '-l', local + 'pg.log', '-o', "-h 127.0.0.1 -p 55439 -k ''", '-w', 'start'])
  verifyCluster()
  const env = pgEnv()
  for (const name of ['rive_local', 'rive_test']) {
    const result = run(
      'psql',
      ['-XAt', '-d', 'postgres', '-c', "select 1 from pg_database where datname='" + name + "'"],
      env,
    )
    if (!result.trim()) run('createdb', [name], env)
  }
}
export function pgEnv() {
  return {
    ...cleanEnv(),
    PGHOST: '127.0.0.1',
    PGPORT: '55439',
    PGUSER: 'rive',
    PGPASSWORD: readFileSync(local + 'postgres-secret', 'utf8'),
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) init()
