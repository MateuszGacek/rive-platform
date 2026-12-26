import express from 'express'
import helmet from 'helmet'
import { fileURLToPath } from 'node:url'
import { globSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const website = process.argv[2] === 'web'
const test = process.env.RIVE_DB === 'rive_test'
const port = (website ? 4321 : 5173) + (test ? 1 : 0)
const root = fileURLToPath(
  new URL(
    website ? (test ? '../../../.local/test-web/' : '../../web/dist/') : '../../panel/dist/',
    import.meta.url,
  ),
)
const hashes = new Set<string>()
for (const file of globSync('**/*.html', { cwd: root })) {
  const html = readFileSync(root + file, 'utf8')
  // An external script has an empty body. Match it too, or it would swallow the next inline script.
  for (const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    if (match[1]) hashes.add("'sha256-" + createHash('sha256').update(match[1]).digest('base64') + "'")
  }
}
const app = express()
app.use(
  helmet({
    strictTransportSecurity: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'", ...hashes],
        'img-src': ["'self'", 'data:', 'http://127.0.0.1:' + (test ? 4322 : 4321)],
        'connect-src': ["'self'", 'http://127.0.0.1:' + (test ? 3101 : 3100)],
        'style-src': ["'self'", "'unsafe-inline'"],
        'font-src': ["'self'", 'data:'],
        'frame-ancestors': ["'none'"],
        'upgrade-insecure-requests': null,
      },
    },
  }),
)
app.use(express.static(root, { maxAge: 0, redirect: true, dotfiles: 'deny' }))
app.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
