import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = execFileSync(
  'git',
  [
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
    '--',
    'apps',
    'packages',
    'scripts',
    'tests',
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'tsconfig.json',
    'playwright.config.ts',
    'eslint.config.js',
    '.gitignore',
  ],
  { encoding: 'utf8' },
)
  .split('\0')
  .filter(Boolean)
  .sort()
const digest = createHash('sha256')
for (const file of files) {
  const bytes = readFileSync(file)
  digest.update(file + '\0' + bytes.length + '\0')
  digest.update(bytes)
}
console.log('rivé local', files.length, 'files', digest.digest('hex'))
