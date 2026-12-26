import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { getMigrations } from 'better-auth/db/migration'
import { auth } from './auth.js'
import { transaction, pool } from './db.js'
const dir = new URL('../migrations/', import.meta.url)
try {
  await transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock(7362)')
    const plan = await getMigrations(auth.options)
    if (plan.schemaProblems.length) throw Error(plan.schemaProblems.join(', '))
    await plan.runMigrations()
    await client.query(
      'create table if not exists schema_migrations(name text primary key, digest text not null, applied_at timestamptz default now())',
    )
    for (const file of readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      const sql = readFileSync(new URL(file, dir), 'utf8')
      const digest = createHash('sha256').update(sql).digest('hex')
      const prior = await client.query('select digest from schema_migrations where name=$1', [file])
      if (prior.rowCount) {
        if (prior.rows[0].digest !== digest) throw Error('Applied migration changed: ' + file)
        continue
      }
      await client.query(sql)
      await client.query('insert into schema_migrations(name,digest) values ($1,$2)', [file, digest])
      console.log('Applied', file)
    }
  })
} finally {
  await pool.end()
}
