import { test, expect, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const panel = 'http://127.0.0.1:5174'
const web = 'http://127.0.0.1:4322'
const name = 'Sierpniowy spacer po lesie'
const description = 'Spotkanie przy recepcji. Zapytaj o trasę i warunki udziału.'

async function openAdmin(page: Page) {
  const account = JSON.parse(readFileSync('.local/test-access.json', 'utf8')).admin
  await page.goto(panel)
  await page.getByLabel('Adres e-mail').fill(account.email)
  await page.getByLabel('Hasło').fill(account.password)
  await page.getByRole('button', { name: 'Zaloguj się' }).click()
  const code = page.getByLabel('Kod weryfikacyjny')
  await code.waitFor()
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'src/code.ts', 'admin'], {
    cwd: 'apps/api',
    env: { ...process.env, RIVE_DB: 'rive_test' },
    encoding: 'utf8',
  })
  await code.fill(output.trim().slice(-6))
  await page.getByRole('button', { name: 'Potwierdź' }).click()
  await page.getByRole('heading', { name: 'Dziś w rivé' }).waitFor()
}

async function guestEvents(page: Page) {
  const snapshot = page.waitForResponse(web + '/published.json')
  await page.goto(web)
  const { events } = await (await snapshot).json()
  return events.filter((event: { name: string }) => event.name === name)
}

test('WEB-04 EVT-01 publication, concurrent edit conflict, guest contact, expiry and withdrawal', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openAdmin(page)
  await page.getByRole('link', { name: 'Vouchery i wydarzenia' }).click()
  await page.getByRole('button', { name: 'Wydarzenia', exact: true }).click()
  await page.getByLabel('Nazwa', { exact: true }).fill(name)
  await page.getByLabel('Początek (czas urządzenia)', { exact: true }).fill('2027-08-03T17:15')
  await page.getByLabel('Liczba biletów').fill('18')
  await page.getByLabel('Cena biletu (zł)').fill('55,50')
  await page.getByRole('button', { name: 'Dodaj wydarzenie' }).click()
  await expect(page.getByText(name, { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Marketing' }).click()
  const card = page.getByRole('article', { name })
  await expect(card).toContainText('Nieopublikowane')
  await expect(card.getByRole('button', { name: 'Opublikuj wydarzenie' })).toBeDisabled()
  await card.getByLabel('Opis wydarzenia').fill(description)
  await expect(card.locator('p').filter({ hasText: description })).toBeVisible()

  const second = await context.newPage()
  await second.goto(panel + '/#marketing')
  const competing = second.getByRole('article', { name })
  await competing.getByLabel('Opis wydarzenia').fill('Drugi szkic testowy.')

  const guest = await context.newPage()
  await guest.setViewportSize({ width: 390, height: 844 })
  await guest.clock.setFixedTime(new Date('2027-02-10T11:00:00Z'))
  expect(await guestEvents(guest)).toEqual([])
  await card.getByRole('button', { name: 'Opublikuj wydarzenie' }).click()
  await expect(card).toContainText('Na stronie · wersja 1')
  await competing.getByRole('button', { name: 'Opublikuj wydarzenie' }).click()
  await expect(competing.getByRole('alert')).toContainText('Treść uległa zmianie')
  await competing.getByRole('button', { name: 'Sprawdź najnowszą wersję' }).click()
  await expect(competing.getByLabel('Opis wydarzenia')).toHaveValue('Drugi szkic testowy.')
  await competing.getByRole('button', { name: 'Przyjmij nowszą treść' }).click()
  await expect(competing.getByLabel('Opis wydarzenia')).toHaveValue(description)

  expect(await guestEvents(guest)).toEqual([
    { name, description, startsAt: '2027-08-03T15:15:00.000Z', price: 5550 },
  ])
  const row = guest.locator('.event-row').filter({ hasText: name })
  await expect(row).toContainText(description)
  await expect(row).toContainText('55,50')
  await expect(row).toContainText('17:15')
  await expect(row.getByRole('button')).toHaveCount(0)
  expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(await guest.evaluate(() => document.body.scrollWidth <= document.body.clientWidth)).toBeTruthy()
  await row.getByRole('link', { name: /Zapytaj o bilety/ }).click()
  await expect(guest).toHaveURL(web + '/kontakt/')

  await guest.clock.setFixedTime(new Date('2027-08-03T15:16:00Z'))
  await guest.goto(web, { waitUntil: 'networkidle' })
  await expect(row).toHaveCount(0)
  await card.getByRole('button', { name: 'Wycofaj ze strony' }).click()
  await expect(card).toContainText('Nieopublikowane · wersja 2')
  expect(await guestEvents(guest)).toEqual([])
})
