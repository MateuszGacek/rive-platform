import { PgBoss } from 'pg-boss'
import { config, now, transaction, closeOnSignal } from './db.js'
import { coreActions } from './core/index.js'
const boss = new PgBoss(config)
boss.on('error', () => console.error('Queue unavailable'))
const queue = 'expire-booking-holds'
await boss.start()
await boss.createQueue(queue)
await boss.work(queue, { pollingIntervalSeconds: 1 }, async () => {
  await transaction(async (client) => {
    const { count } = await coreActions.expire(client, {}, { actor: 'worker', now: now() })
    if (count)
      await client.query("insert into audit_log(actor,action,result) values ('worker','expire',$1)", [
        String(count),
      ])
    await client.query("delete from commands where created_at<now()-interval '2 days'")
  })
})
await boss.schedule(queue, '* * * * *')
await boss.send(queue, {})
console.log('Worker ready')
closeOnSignal(() => boss.stop())
