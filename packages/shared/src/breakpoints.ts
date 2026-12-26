// Resolve shared and layout-specific breakpoints at build time.
// Native CSS custom properties do not interpolate in media conditions.
const widths: Record<string, number> = {
  'calendar-one': 365,
  'desk-narrow': 420,
  'calendar-two': 550,
  'web-stack': 640,
  'compact-controls': 720,
  'calendar-controls': 740,
  'web-drawer': 820,
  'desk-stack': 920,
  'web-condensed': 1000,
  'desk-drawer': 1140,
  'web-compact': 1200,
  'desk-compact': 1300,
  'calendar-four': 1330,
}
export const breakpoints = {
  postcssPlugin: 'rive-breakpoints',
  AtRule: {
    media(rule: { params: string }) {
      rule.params = rule.params.replace(/\(--rive-([\w-]+)\)/g, (_, name: string) => {
        if (!Object.hasOwn(widths, name)) throw Error('Unknown breakpoint ' + name)
        return '(max-width: ' + widths[name] + 'px)'
      })
    },
  },
}
