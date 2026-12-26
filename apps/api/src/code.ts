import { access, code } from './accounts.js'
const role = process.argv.slice(2).find((arg) => arg !== '--local-account') ?? 'reception'
const pin = code(role)
if (process.argv.includes('--local-account')) {
  if (!process.stdout.isTTY) throw Error('Dane testowe są dostępne tylko w lokalnym terminalu.')
  console.log(
    'Panel http://127.0.0.1:5173/\nE-mail',
    access()[role].email,
    '\nHasło lokalne',
    access()[role].password,
  )
}
console.log(access()[role].email, '· TOTP', pin)
