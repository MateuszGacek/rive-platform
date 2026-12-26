import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const web = 'http://127.0.0.1:4322'
const panel = 'http://127.0.0.1:5174'
const credentials = JSON.parse(readFileSync('.local/test-access.json', 'utf8'))
const byButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function signIn(page: Page, role: string) {
  await page.goto(panel)
  await page.getByLabel('Adres e-mail').fill(credentials[role].email)
  await page.getByLabel('Hasło').fill(credentials[role].password)
  await byButton(page, 'Zaloguj się').click()
  const field = page.getByLabel('Kod weryfikacyjny')
  await field.waitFor()
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'src/code.ts', role], {
    cwd: 'apps/api',
    env: { ...process.env, RIVE_DB: 'rive_test' },
    encoding: 'utf8',
  })
  await field.fill(output.trim().slice(-6))
  await byButton(page, 'Potwierdź').click()
  await byButton(page, 'Moje konto').waitFor()
}
async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
async function fits(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1)
}
test('R01 R04 R09 C01 C03 C05 mobile checkout through front desk settlement', async ({ page, context }) => {
  const requests = new Set<string>()
  page.on('request', (req) => requests.add(new URL(req.url()).origin))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(web)
  await expect(page.getByLabel('Przyjazd', { exact: true })).toHaveValue('2027-02-10')
  await page.keyboard.press('Tab')
  await expect(page.getByText('Przejdź do treści')).toBeFocused()
  await byButton(page, 'Menu').click()
  await page.keyboard.press('Escape')
  await expect(byButton(page, 'Menu')).toBeFocused()
  await fits(page)
  await audit(page)
  await byButton(page, 'Sprawdź dostępność').click()
  await byButton(page, 'Wybierz Studio').click()
  await expect(page.locator('#total')).toHaveText(/1\s?000,00/)
  await expect(page.locator('#deposit')).toHaveText(/300,00/)
  await expect(page.locator('#bank-option')).toBeHidden()
  await page.getByLabel('Imię i nazwisko').fill('Próba Studio')
  await page.locator('#order [name=email]').fill('studio@example.test')
  await expect(page.locator('#order [name=terms]')).not.toBeChecked()
  await page.locator('#order [name=terms]').check()
  await fits(page)
  await audit(page)
  await byButton(page, 'Rezerwuję z obowiązkiem zapłaty').click()
  await expect(page.locator('#booking-status')).toContainText('Termin zablokowany')
  await byButton(page, 'Symuluj wpłatę zaliczki').click()
  await expect(page.locator('#booking-status')).toContainText('Rezerwacja potwierdzona')
  await expect(page.locator('#due')).toHaveText(/700,00/)
  await expect(page.locator('#version')).toContainText('local-v1')
  await page.reload()
  await expect(page.locator('#booking-status')).toContainText('Rezerwacja potwierdzona')
  expect([...requests].filter((o) => ![web, 'http://127.0.0.1:3101', 'null'].includes(o))).toEqual([])
  expect(await context.cookies()).toHaveLength(0)
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  await page.setViewportSize({ width: 1440, height: 940 })
  await signIn(page, 'reception')
  await page.getByRole('link', { name: 'Rezerwacje', exact: true }).first().click()
  const line = page.locator('li.booking-line').filter({ hasText: 'Próba Studio' })
  await line.getByText('Szczegóły').click()
  const dialog = page.getByRole('dialog')
  await byButton(page, 'Zamelduj').click()
  await byButton(page, 'Wymelduj').waitFor()
  await byButton(page, 'Rachunek').click()
  for (const [label, category, amount] of [
    ['Masaż próbny', 'massage', '80'],
    ['Herbata', 'pos', '40'],
  ]) {
    await byButton(page, 'Dodaj pozycję').click()
    await dialog.getByLabel('Nazwa pozycji').fill(label)
    await dialog.getByLabel('Kategoria').selectOption(category)
    await dialog.locator('[name=amount]').fill(amount)
    await dialog.locator('form button[type=submit]').click()
    await expect(dialog.locator('li.entry').filter({ hasText: label })).toHaveCount(1)
  }
  await expect(dialog).toContainText(/820,00/)
  await audit(page)
  for (const amount of ['400', '420']) {
    await byButton(page, 'Przyjmij wpłatę').click()
    await dialog.locator('[name=amount]').fill(amount)
    await dialog.locator('form button[type=submit]').click()
    await expect(dialog.locator('form')).toHaveCount(0)
  }
  await byButton(page, 'Zamknij rachunek').click()
  await dialog.getByRole('checkbox').check()
  await dialog.locator('form button[type=submit]').click()
  await expect(dialog).toContainText('Zamknięty')
  await byButton(page, 'Rezerwacja').click()
  await byButton(page, 'Wymelduj').click()
  await expect(byButton(page, 'Wymelduj')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.goto(panel + '/#cleaning')
  await expect(page.locator('main')).toContainText('S01')
  await expect(page.locator('main')).toContainText(/sprzątania/i)
})
test('R08 R09 R11 CMS, responsive screens, shared button token, keyboard and accessibility', async ({
  page,
}) => {
  const errs: string[] = []
  page.on('pageerror', (e) => errs.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) errs.push(m.text())
  })
  // Direction A uses Oak for the main action on the guest site. The panel keeps Forest.
  const checkToken = async (expected: string) => {
    const first = page.locator('.rv-primary:visible').first()
    await first.waitFor()
    const color = () => first.evaluate((el) => getComputedStyle(el).backgroundColor)
    const original = await color()
    expect(original).toBe(expected)
    await page.evaluate(() => document.documentElement.style.setProperty('--button-primary', '#373456'))
    await expect.poll(color).toBe('rgb(55, 52, 86)')
    await page.evaluate(() => document.documentElement.style.removeProperty('--button-primary'))
    await expect.poll(color).toBe(original)
  }
  await page.goto(web)
  await expect(page.locator('#published h2')).toHaveText('Leśne studio')
  await checkToken('rgb(194, 163, 125)')
  await page.goto(panel + '/catalog.html')
  await byButton(page, 'Otwórz okno').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await signIn(page, 'admin')
  await expect(page.getByRole('heading', { name: 'Dziś w rivé' })).toBeVisible()
  await checkToken('rgb(38, 64, 51)')
  await audit(page)
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await fits(page)
    await page.screenshot({ path: '.local/panel-' + width + '.png' })
  }
  await byButton(page, 'Otwórz menu').click()
  await page.getByRole('dialog').getByRole('link', { name: 'Marketing' }).click()
  await expect(page.locator('main')).toContainText(/publik/i)
  await fits(page)
  for (const path of ['/', '/day-spa/', '/zasady/', '/kontakt/']) {
    await page.goto(web + path)
    await fits(page)
    await audit(page)
  }
  expect(errs).toEqual([])
})
test('R07 R08 marketing publishes a preview and cannot navigate to guest records', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 820 })
  await signIn(page, 'marketing')
  await page.goto(panel + '/#guests')
  await expect(page.getByRole('link', { name: 'Goście', exact: true })).toHaveCount(0)
  const title = page.locator('input[name=title]')
  await expect(title).toHaveValue('Leśne studio')
  const commit = async (text: string, photo: string) => {
    await title.fill(text)
    await page.getByLabel('Zdjęcie').selectOption(photo)
    await expect(page.getByRole('heading', { name: text, exact: true })).toBeVisible()
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/api/publish') && r.request().method() === 'POST',
    )
    await byButton(page, 'Opublikuj lokalnie').click()
    expect((await response).status()).toBe(200)
    await expect(title).toHaveValue(text)
  }
  const guest = await page.context().newPage()
  await commit('Próba <em>lokalna</em>', 'spa')
  await guest.goto(web)
  await expect(guest.locator('#published h2')).toHaveText('Próba <em>lokalna</em>')
  await expect(guest.locator('#published em')).toHaveCount(0)
  await expect(guest.locator('#published img')).toHaveAttribute('src', '/images/spa.webp')
  await commit('Leśne studio', 'forest')
  await guest.reload()
  await expect(guest.locator('#published h2')).toHaveText('Leśne studio')
})
test('outage keeps offer, legal information and contact online and fails closed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto(web)
  await expect(page.locator('#published h2')).toHaveText('Leśne studio')
  await expect
    .poll(() => page.locator('#published img').evaluate((i) => (i as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
  await page.goto(web + '/zasady/')
  await expect(page.getByRole('main')).toContainText('local-v1')
  await page.goto(web + '/noclegi/')
  await expect(page.locator('#search-status')).toContainText('Nie udało')
  await expect(page.locator('#list button')).toHaveCount(0)
  await page.goto(web + '/kontakt/')
  await expect(page.locator('main a[href^="tel:"]').first()).toBeVisible()
  await expect(page.locator('main')).toContainText('recepcja@example.test')
  await page.goto(web + '/day-spa/')
  await expect(page.locator('#result')).toContainText('Nie udało')
  await expect(page.locator('a[href^="tel:"]').first()).toBeVisible()
})
test('reconnect checks the current pool and retains publication', async ({ page }) => {
  await page.goto(web)
  await expect(page.locator('#published h2')).toHaveText('Leśne studio')
  await page.goto(web + '/day-spa/')
  await expect(page.locator('#result')).toContainText('Są wolne terminy')
  await page.locator('#day').fill('2027-03-19')
  await page.locator('#spa button[type="submit"]').click()
  await expect(page.locator('#result')).toContainText('Brak wolnych')
})
