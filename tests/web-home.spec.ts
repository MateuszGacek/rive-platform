import { expect, test, type Page } from '@playwright/test'

const web = 'http://127.0.0.1:4322'
const opacity = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => Number(getComputedStyle(el).opacity))
const scroll = (page: Page, screens: number) =>
  page.evaluate((n) => window.scrollTo({ top: n * innerHeight, behavior: 'instant' }), screens)

test('WEB-HOME scrolling walks into the house and ends in the morning', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(web)
  expect(await opacity(page, '.hero-content')).toBe(1)
  await scroll(page, 1.9)
  // The house has opened and its form no longer catches clicks meant for the room.
  await expect.poll(() => opacity(page, '.house')).toBe(0)
  await expect.poll(() => opacity(page, '.inside > div')).toBe(1)
  await page.locator('#published').click()
  await page.waitForURL(web + '/noclegi/')
  await page.goto(web)
  await page.locator('.daybreak').evaluate((el) =>
    window.scrollTo({ top: (el as HTMLElement).offsetTop + (el as HTMLElement).offsetHeight - innerHeight }),
  )
  await expect.poll(() => opacity(page, '.dawn-night')).toBe(0)
  await expect.poll(() => opacity(page, '.dawn-action')).toBe(1)
})

test('WEB-HOME keyboard focus is always visible in the scroll scenes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(web)
  await page.locator('#termin button[type=submit]').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('#published')).toBeFocused()
  await expect.poll(() => opacity(page, '.inside > div')).toBe(1)
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('#termin button[type=submit]')).toBeFocused()
  await expect.poll(() => opacity(page, '.hero-content')).toBe(1)
  await page.locator('.plans a').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('.dawn-action a')).toBeFocused()
  await expect.poll(() => opacity(page, '.dawn-action')).toBe(1)
})

test('WEB-HOME reduced motion gets a plain readable page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(web)
  for (const part of ['.hero-content', '.house', '.inside > div', '.dawn-action'])
    expect(await opacity(page, part)).toBe(1)
  await expect(page.locator('.approach')).toHaveCSS('display', 'block')
})

test('WEB-HOME Day SPA price follows current rates and room links keep the dates', async ({ page }) => {
  await page.route('**/api/spaAvailability', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': web },
      json: {
        day: '2027-02-10',
        available: true,
        opens: '10:00',
        closes: '21:00',
        minuteRate: 125,
        packagePrice: 17000,
      },
    }),
  )
  await page.goto(web)
  const slider = page.locator('#spa-minutes')
  for (const [minutes, total] of [
    ['120', /150,00/], // metered
    ['240', /170,00/], // the package is cheaper
    ['300', /245,00/], // package and 60 extra minutes
  ] as const) {
    await slider.fill(minutes)
    await expect(page.locator('#spa-total')).toHaveText(total)
  }
  await expect(page.locator('.room[data-pool=studio]')).toHaveAttribute('href', /from=\d{4}-.*guests=2$/)
  await expect(page.locator('.room[data-pool=studio] .room-price')).toContainText('za noc')
})
