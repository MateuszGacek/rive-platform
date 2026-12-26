import { readFileSync, writeFileSync } from 'node:fs'
// Include the original license and copyright notices with the distributed font files.
const fonts = ['dm-sans', 'lora'].map((font) =>
  readFileSync('packages/shared/node_modules/@fontsource-variable/' + font + '/LICENSE', 'utf8'),
)
for (const app of ['panel', 'web'])
  writeFileSync('apps/' + app + '/dist/FONT-LICENSES.txt', fonts.join('\n\n'))
