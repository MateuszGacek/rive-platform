import { execFileSync } from 'node:child_process'
import { init } from './database.mjs'
init()
for (const task of ['migrate', 'seed'])
  execFileSync('pnpm', ['--filter', '@rive/api', task], {
    stdio: 'inherit',
    env: { ...process.env, RIVE_DB: 'rive_local' },
  })
