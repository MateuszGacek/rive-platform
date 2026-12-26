import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { requireFreePorts } from './ports.mjs'
import { init } from './database.mjs'
if (
  ![
    'apps/api/dist/main.js',
    'apps/web/dist/index.html',
    'apps/panel/dist/index.html',
    '.local/access.json',
  ].every((f) => existsSync(f))
)
  throw Error('Run pnpm run setup and pnpm build first.')
await requireFreePorts([3100, 4321, 5173])
init()
const children = []
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) child.kill('SIGTERM')
}
for (const args of [['main'], ['worker'], ['static', 'web'], ['static', 'panel']]) {
  const [file, ...rest] = args
  const child = spawn(process.execPath, ['--import', 'tsx', 'dist/' + file + '.js', ...rest], {
    cwd: 'apps/api',
    stdio: 'inherit',
    env: { ...process.env, RIVE_DB: 'rive_local' },
  })
  children.push(child)
  child.on('exit', (code) => {
    if (stopping) return
    console.error(
      'Process stopped:',
      args.join(' '),
      code,
      '— restart with pnpm start after resolving the failure.',
    )
    process.exitCode = 1
  })
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop(0))
