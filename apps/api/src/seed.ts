import { pool, transaction, now } from './db.js'
import { provision } from './accounts.js'
import { seedCore, seedLodging } from './core/index.js'
try {
  await transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock(7362)')
    await provision()
    if (!(await client.query('select id from room_types limit 1')).rowCount)
      await seedCore(client, { actor: 'seed', now: now() })
    else await seedLodging(client)
  })
  console.log('Syntetyczne konta i obiekt gotowe.')
} finally {
  await pool.end()
}
