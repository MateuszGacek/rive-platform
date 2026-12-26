import { writeFile, rename, access } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { database, transaction, now } from './db.js'
import type { PoolClient } from 'pg'
import type { Publication, EventPage } from '@rive/shared'
const dir = new URL(
  database === 'rive_test' ? '../../../.local/test-web/' : '../../web/dist/',
  import.meta.url,
)
export async function latest(client: PoolClient): Promise<Publication> {
  return (
    await client.query(
      'select title,description,photo,version from publications order by version desc limit 1',
    )
  ).rows[0]
}
export async function eventPages(client: PoolClient, at: Date): Promise<EventPage[]> {
  const { rows } = await client.query(
    `select e.id,e.name,e.starts_at as "startsAt",e.price,coalesce(p.description,'') as description,
 coalesce(p.published,false) as published,coalesce(p.version,0) as version
 from events e left join lateral (select * from event_pages where event_id=e.id order by version desc limit 1) p on true
 where e.starts_at>$1 order by e.starts_at,e.id`,
    [at],
  )
  return rows.map((e) => ({ ...e, startsAt: e.startsAt.toISOString() }))
}
// Serialize exports separately from editorial writes. A restart can replay the last committed version.
export async function exportSite() {
  await access(new URL('index.html', dir))
  await transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock(83491)')
    const file = new URL('.snapshot-' + randomUUID(), dir)
    const events = (await eventPages(client, now()))
      .filter((e) => e.published)
      .map(({ name, description, startsAt, price }) => ({ name, description, startsAt, price }))
    await writeFile(file, JSON.stringify({ ...(await latest(client)), events }))
    await rename(file, new URL('published.json', dir))
  })
}
