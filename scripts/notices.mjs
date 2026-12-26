import { readFileSync, writeFileSync } from 'node:fs'
// Include the original license and copyright notices with the distributed font files.
const license = (owner, font) =>
  readFileSync(owner + '/node_modules/@fontsource-variable/' + font + '/LICENSE', 'utf8')
const shared = ['dm-sans', 'lora'].map((font) => license('packages/shared', font))
const guest = ['brygada-1918', 'hanken-grotesk'].map((font) => license('apps/web', font))
for (const [app, fonts] of [
  ['panel', shared],
  ['web', [...shared, ...guest]],
])
  writeFileSync('apps/' + app + '/dist/FONT-LICENSES.txt', fonts.join('\n\n'))
