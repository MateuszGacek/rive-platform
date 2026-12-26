import { expect, test, type Page } from '@playwright/test'

const web = 'http://127.0.0.1:4322'

// Freeze the page turn halfway, so the test sees the rotation and not only a finished navigation.
async function freezeTurns(page: Page) {
  await page.addInitScript(() => {
    addEventListener('pagereveal', (event) => {
      const root = document.documentElement
      const turn = (event as PageRevealEvent).viewTransition
      root.dataset.turn = 'none'
      if (!turn) return
      turn.ready.then(
        () => {
          const running = document
            .getAnimations()
            .filter((a) => (a.effect as KeyframeEffect).pseudoElement?.startsWith('::view-transition'))
          for (const animation of running) {
            animation.pause()
            animation.currentTime = 300
          }
          root.dataset.turn = [...(turn as unknown as { types: Set<string> }).types].join()
        },
        () => (root.dataset.turn = 'none'),
      )
    })
  })
}
const direction = (page: Page) => page.locator('html').getAttribute('data-turn')
const sides = (page: Page) =>
  page.evaluate(() =>
    ['old', 'new'].map((side) => {
      const { transform } = getComputedStyle(
        document.documentElement,
        '::view-transition-' + side + '(root)',
      )
      return transform === 'none' ? 0 : new DOMMatrix(transform).m13
    }),
  )

test('WEB-TURN main pages rotate as cube walls and Back reverses the way', async ({ page }) => {
  await freezeTurns(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(web)
  const menu = page.locator('#sections')
  await menu.getByRole('link', { name: 'Noclegi', exact: true }).click()
  await page.waitForURL(web + '/noclegi/')
  await expect.poll(() => direction(page)).toBe('right')
  // Both walls are visibly turned, not flat.
  for (const turned of await sides(page)) expect(Math.abs(turned)).toBeGreaterThan(0.2)
  await page.goBack()
  await page.waitForURL(web + '/')
  await expect.poll(() => direction(page)).toBe('left')
  for (const turned of await sides(page)) expect(Math.abs(turned)).toBeGreaterThan(0.2)
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('WEB-TURN search form, legal pages and reduced motion change at once', async ({ page }) => {
  await freezeTurns(page)
  await page.goto(web)
  await page.getByRole('button', { name: 'Sprawdź dostępność', exact: true }).click()
  await page.waitForURL(/\/noclegi\/\?from=/)
  await expect.poll(() => direction(page)).toBe('none')
  await page.getByRole('link', { name: 'Warunki rezerwacji', exact: true }).click()
  await page.waitForURL(/\/zasady\//)
  await expect.poll(() => direction(page)).toBe('none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(web)
  await page.locator('#published').click()
  await page.waitForURL(web + '/noclegi/')
  await expect.poll(() => direction(page)).toBe('none')
})

test('WEB-TURN a press during the turn reaches the control underneath', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(web)
  const target = (await page.locator('#sections').getByRole('link', { name: 'Kontakt' }).boundingBox())!
  await page.locator('#sections').getByRole('link', { name: 'Day SPA' }).click()
  await page.waitForURL(web + '/day-spa/')
  await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2)
  await page.waitForURL(web + '/kontakt/')
})
