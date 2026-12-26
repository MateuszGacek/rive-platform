import { test, expect, type Locator, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const origin = 'http://127.0.0.1:5174'
const button = (parent: Page | Locator, name: string) => parent.getByRole('button', { name, exact: true })
const field = (parent: Page | Locator, name: string) => parent.locator('[name="' + name + '"]')

async function openPanel(page: Page) {
  const account = JSON.parse(readFileSync('.local/test-access.json', 'utf8')).admin
  await page.goto(origin)
  await page.getByLabel('Adres e-mail').fill(account.email)
  await page.getByLabel('Hasło').fill(account.password)
  await button(page, 'Zaloguj się').click()
  const code = page.getByLabel('Kod weryfikacyjny')
  await code.waitFor()
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'src/code.ts', 'admin'], {
    cwd: 'apps/api',
    env: { ...process.env, RIVE_DB: 'rive_test' },
    encoding: 'utf8',
  })
  await code.fill(output.trim().slice(-6))
  await button(page, 'Potwierdź').click()
  await page.getByRole('heading', { name: 'Dziś w rivé' }).waitFor()
}

test('R03 R05 R06 R09 CAT-01 POS-01 calendar, price change, sale, lost response, Booking, SPA, voucher and shifts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openPanel(page)
  const dialog = page.getByRole('dialog')
  const go = (name: string) => page.getByRole('link', { name, exact: true }).click()
  const close = async () => {
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  const guest = 'Grupa Czerwiec'
  const from = '2027-06-22'
  const to = '2027-06-24'
  const dates = async () => {
    await field(dialog, 'from').fill(from)
    await field(dialog, 'to').fill(to)
  }
  const changeCoffeePrice = async (price: string) => {
    await go('Administracja')
    await button(page, 'Cennik').click()
    const row = page.locator('main li').filter({ hasText: 'Kawa' })
    await button(row, 'Zmień cenę').click()
    const amount = field(row, 'amount')
    const previous = await amount.inputValue()
    await amount.fill(price)
    await button(row, 'Zapisz cenę').click()
    await expect(button(row, 'Zmień cenę')).toBeVisible()
    await expect(row.locator('strong')).toContainText(price)
    return previous
  }
  const previousPrice = await changeCoffeePrice('13,50')
  await go('Noclegi')
  const firstNight = page.locator('li').filter({ has: page.locator('time[datetime="' + from + '"]') })
  await page.getByLabel('Pierwszy dzień', { exact: true }).fill(from)
  await expect(firstNight).toBeVisible()
  await expect(page.locator('.night-grid time')).toHaveCount(14)
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(1)
    await page
      .locator('article')
      .filter({ hasText: 'Wolne noclegi' })
      .screenshot({ path: '.local/panel-calendar-' + width + '.png' })
  }
  await firstNight.getByRole('button', { name: /Studio/ }).click()
  await expect(field(dialog, 'from')).toHaveValue(from)
  await expect(field(dialog, 'to')).toHaveValue('2027-06-23')
  await expect(field(dialog, 'pool')).toHaveValue('studio')
  await dates()
  await field(dialog, 'name').fill(guest)
  await field(dialog, 'phone').fill('000000000')
  await expect(dialog).toContainText(/Cały pobyt · 1\s?000,00/)
  await button(dialog, 'Potwierdź rezerwację').click()
  await expect(dialog.getByRole('heading', { name: guest })).toBeVisible()
  await button(dialog, 'Zmień termin').click()
  await field(dialog, 'to').fill('2027-06-25')
  await expect(dialog).toContainText(/Cały pobyt · 1\s?500,00/)
  await button(dialog, 'Zapisz zmianę terminu').click()
  await expect(dialog).toContainText(/Cena pobytu · 1\s?500,00/)
  await button(dialog, 'Rachunek').click()
  await button(dialog, 'Dodaj pozycję').click()
  await field(dialog, 'label').fill('Herbata testowa')
  await field(dialog, 'amount').fill('12,50')
  // Let PostgreSQL commit, then drop the first response so only the recovery UI can resolve it.
  const keys: string[] = []
  await page.route('**/api/charge', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    keys.push(request.headers()['idempotency-key'])
    if (keys.length === 1) {
      const response = await route.fetch()
      expect(response.status()).toBe(200)
      return route.abort('failed')
    }
    await route.continue()
  })
  await dialog.locator('form button[type=submit]').click()
  await button(dialog, 'Ponów z tym samym identyfikatorem').click()
  await expect(dialog.locator('li.entry').filter({ hasText: 'Herbata testowa' })).toHaveCount(1)
  expect(keys).toEqual([expect.any(String), keys[0]])
  await expect(dialog).toContainText(/1\s?512,50/)
  await button(dialog, 'Gastronomia').click()
  await field(dialog, 'productId').selectOption('coffee')
  await expect(field(dialog, 'productId').locator('option:checked')).toContainText('13,50')
  await field(dialog, 'quantity').fill('2')
  await expect(dialog).toContainText('Suma · 27,00')
  await field(dialog, 'paid').selectOption('cash')
  await button(dialog, 'Dodaj do rachunku').click()
  await expect(
    dialog.locator('li.entry').filter({ hasText: 'Kawa' }).filter({ hasText: 'Pozycja' }),
  ).toContainText('27,00')
  await expect(dialog.locator('li.entry').filter({ hasText: 'Wpłata' })).toContainText('27,00')
  await expect(dialog).toContainText(/1\s?512,50/)
  await close()
  await expect(firstNight.getByRole('button', { name: /Studio/ })).toBeDisabled()
  await changeCoffeePrice(previousPrice)

  await go('Booking.com')
  await button(page, 'Importuj rezerwację').click()
  await field(dialog, 'externalRef').fill('OTA-PANEL-06')
  await dates()
  await field(dialog, 'name').fill('Grupa z kanału')
  await field(dialog, 'amount').fill('1000')
  await button(dialog, 'Zapisz import').click()
  await expect(dialog).toContainText('Konflikt terminów')
  await expect(dialog).toContainText(guest)
  await button(dialog, 'Zmień lub anuluj w imporcie').click()
  await field(dialog, 'action').selectOption('cancel')
  await button(dialog, 'Potwierdź anulowanie').click()
  await expect(dialog).toContainText('Anulowana')
  await close()
  await button(page, 'Zapisz aktualizację').click()
  await dates()
  await field(dialog, 'amount').fill('500')
  await field(dialog, 'available').fill('0')
  await button(dialog, 'Potwierdź odnotowanie aktualizacji').click()
  await expect(page.getByRole('main')).toContainText('wolne jednostki 0')

  await go('Day SPA')
  await button(page, 'Nowa rezerwacja').click()
  await field(dialog, 'day').fill('2027-06-26')
  await field(dialog, 'time').fill('17:01')
  await field(dialog, 'kind').selectOption('package')
  await field(dialog, 'name').fill('Grupa SPA')
  await field(dialog, 'phone').fill('000000000')
  await button(dialog, 'Zarezerwuj wejście').click()
  await expect(dialog.getByRole('alert')).toContainText('godzinach otwarcia')
  await expect(field(dialog, 'override')).toHaveCount(0)
  await field(dialog, 'time').fill('17:00')
  await field(dialog, 'guests').fill('41')
  await button(dialog, 'Zarezerwuj wejście').click()
  await expect(dialog.getByRole('alert')).toContainText('Brakuje miejsc')
  await field(dialog, 'override').check()
  await field(dialog, 'guests').fill('2')
  await expect(field(dialog, 'override')).toHaveCount(0)
  await button(dialog, 'Zarezerwuj wejście').click()
  await expect(dialog).toContainText('Grupa SPA · 1')
  await expect(dialog).toContainText('Grupa SPA · 2')
  await close()

  await go('Vouchery i wydarzenia')
  const issue = page.locator('article').filter({ hasText: 'Wydaj voucher testowy' })
  await field(issue, 'amount').fill('100')
  await button(issue, 'Wydaj voucher').click()
  const redeem = page.locator('article').filter({ hasText: 'Rozlicz voucher' })
  await expect(field(redeem, 'code')).toHaveValue(/^[A-F0-9]{16}$/)
  const code = await field(redeem, 'code').inputValue()
  await field(redeem, 'amount').fill('20')
  const option = field(redeem, 'id').locator('option').filter({ hasText: guest })
  await field(redeem, 'id').selectOption({ label: await option.innerText() })
  await button(redeem, 'Zastosuj do rachunku').click()
  await expect(dialog).toContainText(/1\s?492,50/)
  await close()
  await expect(issue.locator('li').filter({ hasText: code })).toContainText('80,00')

  await go('Czas pracy')
  await button(page, 'Wpisz ręcznie').click()
  await field(page, 'start').fill('2027-02-06T22:15')
  await field(page, 'end').fill('2027-02-07T01:15')
  await button(page, 'Dodaj wpis').click()
  await expect(page.locator('main li').filter({ hasText: '22:15' })).toContainText('01:15')
  await go('Marketing')
  await expect(page.getByRole('article').filter({ hasText: 'Aktywne rezerwacje ze strony' })).toContainText(
    /\d/,
  )
  await expect(page.getByRole('article').filter({ hasText: 'Zapytania z formularza' })).toContainText(/\d/)
  await page.getByLabel('Tytuł').fill('Test podglądu')
  await page.getByLabel('Zdjęcie').selectOption('spa')
  await expect(page.getByRole('heading', { name: 'Test podglądu' })).toBeVisible()
  await expect(page.locator('img.preview')).toHaveAttribute('src', 'http://127.0.0.1:4322/images/spa.webp')
  await button(page, 'Wczytaj opublikowaną wersję').click()
  await expect(page.getByLabel('Tytuł')).toHaveValue('Leśne studio')
  await button(page, 'Moje konto').click()
  await button(dialog, 'Wyloguj się').click()
  await expect(page.getByLabel('Adres e-mail')).toBeVisible()
})

test('R05 C04 SPA package charged once to a checked-in guest and protected after rights review', async ({
  page,
}) => {
  const guest = 'Gość Alfa'
  const email = 'alfa@example.test'
  const visitor = 'Osoba SPA Alfa'
  const message = 'Test pobytu Alfa i rozliczenia Day SPA.'
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('http://127.0.0.1:4322/kontakt/')
  const contact = page.locator('#contact')
  await contact.getByLabel('E-mail').fill(email)
  await contact.getByLabel('Wiadomość').fill(message)
  await contact.getByRole('button').click()
  await expect(contact.getByRole('status')).toContainText('lokalnej skrzynce')
  await page.getByRole('link', { name: 'Prywatność i cookies' }).click()
  const request = page.locator('#privacy')
  await request.getByLabel('E-mail').fill(email)
  await request.getByLabel('Rodzaj wniosku').selectOption('erase')
  await request.getByRole('button').click()
  await expect(request.getByRole('status')).toContainText('Wniosek przekazano')

  await openPanel(page)
  const go = (name: string) => page.getByRole('link', { name, exact: true }).click()
  const detail = (name: string) =>
    button(page.locator('li.booking-line').filter({ hasText: name }), 'Szczegóły').click()
  const dialog = page.getByRole('dialog')
  const close = async () => {
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  await go('Rezerwacje')
  await detail(guest)
  await expect(dialog).toContainText('Apartament A01')
  await button(dialog, 'Zamelduj').click()
  await expect(button(dialog, 'Wymelduj')).toBeVisible()
  await close()

  // With the fixed test clock a package still incurs the full fee on immediate exit.
  await go('Day SPA')
  await button(page, 'Wejście').click()
  await field(dialog, 'kind').selectOption('package')
  await field(dialog, 'name').fill(visitor)
  await button(dialog, 'Zarejestruj wejście').click()
  const destination = dialog.getByLabel('Rachunek za wejście')
  await expect(destination).toHaveValue('')
  await expect(destination.locator('option').filter({ hasText: 'Gość Beta' })).toHaveCount(0)
  const option = destination.locator('option').filter({ hasText: guest + ' · pokój A01' })
  await destination.selectOption({ label: await option.innerText() })
  await button(dialog, 'Zakończ wizytę').click()
  const entry = dialog.locator('li.entry').filter({ hasText: visitor })
  await expect(dialog.getByRole('heading', { name: guest })).toBeVisible()
  await expect(entry).toHaveCount(1)
  await expect(entry).toContainText('Pakiet 4 h')
  await expect(entry).toContainText('150,00')
  await close()
  await detail(visitor)
  await button(dialog, 'Rachunek').click()
  await expect(dialog).toContainText('Brak operacji do wyświetlenia.')
  await close()

  await go('Administracja')
  await button(page, 'Wnioski o dane').click()
  const row = page.locator('main li').filter({ hasText: email })
  await expect(page.getByRole('main')).toContainText('Dane pozostają bez zmian.')
  await expect(row).toContainText('Wiadomości kontaktowe do oceny · 1')
  await expect(row).toContainText('Chronione rezerwacje z historią rozliczeń · 1')
  await button(row, 'Oznacz jako sprawdzony').click()
  await expect(row.getByText('Sprawdzony', { exact: true })).toBeVisible()
  await page.reload()
  await go('Wiadomości')
  await expect(page.locator('main li').filter({ hasText: email })).toContainText(message)
  await go('Day SPA')
  await detail(visitor)
  await button(dialog, 'Opłata na rachunku · ' + guest + ' · pokój A01').click()
  await expect(dialog.getByRole('heading', { name: guest })).toBeVisible()
  await expect(entry).toHaveCount(1)
  await expect(entry).toContainText('150,00')
})
