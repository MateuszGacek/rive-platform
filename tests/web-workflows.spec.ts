import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";

const web = "http://127.0.0.1:4322";

// Do not rotate this digest when publishing newer terms. Prior receipts must
// keep the exact local-v1 wording, independently of the current policy page.
async function assertLocalV1(page: Page) {
  const wording = await page.locator("#booking-terms").evaluate((root) =>
    Array.from(root.children).map((child) => child.textContent?.trim()).join("\n"));
  expect(createHash("sha256").update(wording).digest("hex"))
    .toBe("2ae37eed8e6ce638a0f65ea596c72772d7b24b087b79ce185e19b85c227eb77a");
}

async function reserveStudio(page: Page, method: "fast" | "transfer") {
  const start = method === "fast" ? "2027-07-12" : "2027-07-05";
  const end = method === "fast" ? "2027-07-14" : "2027-07-07";
  await page.goto(web);
  const from = page.getByLabel("Przyjazd", { exact: true });
  await expect(from).toHaveValue("2027-02-10");
  await from.fill(start);
  await page.getByLabel("Wyjazd", { exact: true }).fill(end);
  await page.getByRole("button", { name: "Sprawdź dostępność" }).click();
  await page.getByRole("button", { name: "Wybierz Studio" }).click();
  await page.getByLabel("Imię i nazwisko").fill("Test Lipcowy");
  await page.getByLabel("E-mail", { exact: true }).fill("lipiec@example.test");
  await expect(page.getByRole("link", { name: /warunki rezerwacji \(local-v1\)/i })).toHaveAttribute("href", "/zasady/local-v1/");
  if (method === "transfer") await page.getByLabel(/Przelew bankowy/).check();
  await page.getByRole("checkbox", { name: /Akceptuję/ }).check();
  await page.getByRole("button", { name: "Rezerwuję z obowiązkiem zapłaty" }).click();
  await expect(page.locator("#booking-status")).toContainText("Termin zablokowany");
  await expect(page).toHaveURL(web + "/rezerwacja/");
  await expect(page.locator("#price")).toHaveText(/1\s?000,00/);
}

async function cancel(page: Page, condition: string) {
  await page.locator("#withdraw summary").click();
  await expect(page.locator("#consequence")).toContainText(condition);
  await page.getByRole("button", { name: "Potwierdzam anulowanie" }).click();
  await expect(page.locator("#booking-status")).toContainText("Rezerwacja anulowana");
  await expect(page.locator("#hold")).toBeHidden();
  await expect(page.locator("#changes")).toBeHidden();
}

test("R02 transfer requires reception settlement, with no fast-payment control", async ({ page }) => {
  await reserveStudio(page, "transfer");
  await expect(page.locator("#deadline")).toContainText(/11 lutego 2027.*12:00/);
  await expect(page.locator("#bank")).toContainText("przelew księguje recepcja");
  await expect(page.locator("#pay")).toBeHidden();
  await cancel(page, "Nie odnotowaliśmy wpłaty");
});

test("C03 scoped change keeps an overlapping studio and preserves the original quote", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await reserveStudio(page, "fast");
  await page.getByRole("button", { name: "Symuluj wpłatę zaliczki" }).click();
  await expect(page.locator("#booking-status")).toContainText("Rezerwacja potwierdzona");
  await page.locator("#move summary").click();
  await page.getByLabel("Nowy przyjazd", { exact: true }).fill("2027-07-13");
  await page.getByLabel("Nowy wyjazd", { exact: true }).fill("2027-07-16");
  await page.getByRole("button", { name: "Sprawdź nową cenę" }).click();
  await expect(page.locator("#quote")).toContainText(/Nowa cena 1\s?500,00/);
  await page.getByRole("button", { name: "Potwierdź zmianę terminu" }).click();
  await expect(page.locator("#feedback")).toContainText("Termin został zmieniony");
  await page.reload();
  await expect(page.locator("#dates")).toContainText(/13 lip 2027.*16 lip 2027/);
  await expect(page.locator("#original-terms")).toBeVisible();
  await expect(page.locator("#original-terms")).toContainText(/12 lip 2027.*14 lip 2027.*1\s?000,00.*300,00.*local-v1/);
  await expect(page.locator("#due")).toHaveText(/1\s?200,00/);
  await expect(page.locator("#version")).toHaveAttribute("href", "/zasady/local-v1/");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#booking-terms")).toBeVisible();
  await expect(page.locator("#private-link")).toBeHidden();
  await expect(page).toHaveURL(web + "/rezerwacja/");
  await assertLocalV1(page);
  await page.emulateMedia({ media: "screen" });
  await cancel(page, "pełny zwrot zaliczki");
  await expect(page.locator("#due-label")).toHaveText("Do zwrotu");
  await expect(page.locator("#due")).toHaveText(/300,00/);
  await expect(page.locator("#settlement")).toContainText("ręcznego potwierdzenia");
  await page.locator("#version").click();
  await expect(page).toHaveURL(web + "/zasady/local-v1/");
  await assertLocalV1(page);
});

test("C02 C04 guest contact, separate newsletter withdrawal and privacy request", async ({ page }) => {
  await page.goto(web + "/kontakt/");
  const email = "lokalny-wniosek@example.test";
  const contact = page.locator("#contact");
  await contact.getByLabel("E-mail").fill(email);
  await contact.getByLabel("Wiadomość").fill("Test lokalny. Proszę o informację o pobycie.");
  await contact.getByRole("button").click();
  await expect(contact.getByRole("status")).toContainText("lokalnej skrzynce");
  const subscribe = page.locator("#subscribe");
  await subscribe.getByLabel("E-mail", { exact: true }).fill(email);
  await expect(subscribe.getByRole("checkbox")).not.toBeChecked();
  await subscribe.getByRole("checkbox").check();
  await subscribe.getByRole("button").click();
  await expect(subscribe.getByRole("status")).toContainText("Zapisano zgodę");
  await page.getByRole("link", { name: "Przejdź do wycofania zgody" }).click();
  await expect(page.locator("#unsubscribe")).toBeVisible();
  await expect(page).toHaveURL(web + "/kontakt/");
  await page.reload();
  await page.getByRole("button", { name: "Wycofuję zgodę" }).click();
  await expect(page.locator("#unsubscribe [role=status]")).toContainText("Zgoda wycofana");
  await page.getByRole("link", { name: "Prywatność i cookies" }).click();
  const request = page.locator("#privacy");
  await request.getByLabel("E-mail").fill(email);
  await request.getByLabel("Rodzaj wniosku").selectOption("restrict");
  await request.getByRole("button").click();
  await expect(request.getByRole("status")).toContainText("Wniosek przekazano");
});

test("R05 C05 Day SPA announces the chosen day with keyboard controls and simulated contact", async ({ page }) => {
  const firstQuote = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/api/spaAvailability"));
  await page.goto(web + "/day-spa/");
  const { minuteRate, packagePrice } = await (await firstQuote).json();
  const pln = (amount: number) => (amount / 100).toLocaleString("pl-PL", { style: "currency", currency: "PLN" });
  const date = page.getByLabel("Dzień wizyty", { exact: true });
  const result = page.locator("#result");
  await expect(result).toHaveAttribute("role", "status");
  await expect(result).toContainText("Są wolne terminy");
  await expect(result).toContainText(pln(minuteRate) + " za minutę");
  await expect(result).toContainText(pln(packagePrice) + " za pakiet 4 godz.");
  await date.fill("2027-03-19");
  const check = page.getByRole("button", { name: "Sprawdź dostępność" });
  await check.focus();
  await page.keyboard.press("Enter");
  await expect(result).toContainText(/19 mar 2027.*Brak wolnych terminów/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Zadzwoń do recepcji" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#telefon")).toContainText("Symulacja połączenia");
  await page.route("**/api/spaAvailability", (route) => route.abort());
  await check.click();
  await expect(result).toContainText("Nie udało się sprawdzić dostępności");
  await expect(result).not.toContainText("zł");
});
