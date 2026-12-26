import { lodging } from '@rive/shared';
import { api, type GuestBooking, type Outputs } from "@rive/shared";
import { localV1 } from "../local-v1";
import { asDate, asMoney, byId, explain, message, moveTo, bindDates, plusDays, today, attempt, privateAccess } from "./forms";

const link = privateAccess("token");
const access = { id: link.get("id") ?? "", token: link.get("token") ?? "" };
const status = byId("booking-status");
const feedback = byId("feedback");
const changes = byId("changes");
const info = byId("booking-info");
const move = byId<HTMLDetailsElement>("move");
const withdraw = byId<HTMLDetailsElement>("withdraw");
const from = byId<HTMLInputElement>("new-from");
const to = byId<HTMLInputElement>("new-to");
const quote = byId("quote");
const confirmChange = byId<HTMLButtonElement>("change-dates");
const reload = byId<HTMLButtonElement>("reload");

const statuses: Record<GuestBooking["status"], [string, string]> = {
  hold: ["Termin zablokowany. Czekamy na wpłatę zaliczki.", "warning"],
  confirmed: ["Rezerwacja potwierdzona.", "success"],
  expired: ["Blokada wygasła. Sprawdź dostępność przed kolejną rezerwacją.", "warning"],
  cancelled: ["Rezerwacja anulowana.", "info"],
  checked_in: ["Pobyt rozpoczęty.", "success"],
  checked_out: ["Pobyt zakończony.", "info"],
  conflict: ["Recepcja ustala dostępność. Skontaktuj się z nami.", "warning"],
  exception: ["Wpłata wymaga sprawdzenia przez recepcję. Poczekaj na wyjaśnienie przed ponowieniem.", "warning"],
};
let current: GuestBooking;
let newPrice: number | undefined;
let propertyDay = "";
let revision = 0;
let busy = false;

function clearQuote() {
  revision++;
  confirmChange.hidden = true;
  newPrice = undefined;
  message(quote, "");
}

function render(booking: Outputs["guestBooking"]) {
  current = booking;
  clearQuote();
  info.hidden = false;
  const [description, tone] = statuses[booking.status];
  message(status, description, tone);
  byId("guest").textContent = booking.name;
  byId("version").textContent = booking.terms;
  byId("lodging").textContent = booking.pool === "spa" ? "Day SPA" : lodging[booking.pool];
  byId("dates").textContent = asDate(booking.from) + " – " + asDate(booking.to);
  byId("number").textContent = String(booking.guests);
  byId("price").textContent = asMoney(booking.total);
  byId("advance").textContent = asMoney(booking.deposit);
  byId("paid").textContent = asMoney(booking.paid);
  const due = booking.status === "hold" ? booking.total - booking.paid : booking.balance;
  byId("due-label").textContent = due < 0 ? "Do zwrotu" : "Pozostało";
  byId("due").textContent = asMoney(Math.abs(due));
  byId("due-row").hidden = !["confirmed","hold","checked_in","checked_out","cancelled"].includes(booking.status);
  const settlement = byId("settlement");
  if (due < 0) message(settlement, "Nadpłatę rozlicza recepcja. Zwrot wymaga ręcznego potwierdzenia.");
  else if (booking.status === "cancelled" && due === 0) message(settlement, "Saldo rozliczone. Brak kwoty do zwrotu.");
  else message(settlement, "");
  byId("reference").textContent = booking.id;
  const original = booking.original;
  byId("original").hidden = !original || (
    original.from === booking.from && original.to === booking.to &&
    original.total === booking.total && original.terms === booking.terms &&
    original.guests === booking.guests && original.pool === booking.pool
  );
  if (original) {
    byId("original-terms").textContent = [
      lodging[original.pool],
      asDate(original.from) + " – " + asDate(original.to),
      original.guests + " os.", asMoney(original.total) + " brutto",
      "zaliczka " + asMoney(original.deposit), "warunki " + original.terms,
    ].join(" · ");
  }
  byId("hold").hidden = booking.status !== "hold";
  byId("pay").hidden = booking.method !== "fast";
  byId("bank").hidden = booking.method !== "transfer";
  if (booking.status === "hold" && booking.expiresAt) {
    const method = booking.method === "transfer" ? "Przelew bankowy" : "Szybka płatność";
    const deadline = new Date(booking.expiresAt).toLocaleString("pl-PL", {
      dateStyle: "long", timeStyle: "short", timeZone: "Europe/Warsaw",
    });
    byId("deadline").textContent = method + " · wpłać " + asMoney(booking.deposit) + " do " + deadline + " (czas w Polsce).";
  }
  changes.hidden = !["hold", "confirmed"].includes(booking.status);
  move.open = false;
  withdraw.open = false;
  const mayChange = booking.from >= plusDays(propertyDay, localV1.changeDays);
  move.hidden = booking.status !== "confirmed" || !mayChange;
  byId("near").hidden = !move.hidden;
  byId("consequence").textContent = !booking.paid
    ? "Po anulowaniu zwolnimy miejsce. Nie odnotowaliśmy wpłaty."
    : mayChange
      ? "Przysługuje Ci pełny zwrot zaliczki. Recepcja ręcznie rozliczy zwrot po anulowaniu."
      : "Do przyjazdu zostało mniej niż " + localV1.changeDays + " dni. Po anulowaniu zaliczka przepada.";
}

async function refresh() {
  if (busy) return;
  busy = true;
  reload.disabled = true;
  info.hidden = true;
  changes.hidden = true;
  message(feedback, "");
  message(status, "Sprawdzamy stan rezerwacji…");
  try {
    if (!access.id || !access.token) {
      message(status, "Brak pełnego linku do rezerwacji. Skontaktuj się z recepcją.", "error");
      return;
    }
    const [day, booking] = await Promise.all([today(), api("guestBooking", access)]);
    propertyDay = day;
    from.min = propertyDay;
    render(booking);
  } catch (error) {
    message(status, explain(error), "error");
  } finally {
    busy = false;
    reload.disabled = false;
  }
}

async function update(action: () => Promise<GuestBooking>, result: string) {
  if (busy) return;
  busy = true;
  clearQuote();
  reload.disabled = true;
  info.inert = true;
  changes.inert = true;
  message(feedback, "Zapisujemy zmianę…");
  try {
    await action();
    const booking = await api("guestBooking", access);
    render(booking);
    message(feedback, result, "info");
    moveTo(byId("booking-heading"));
  } catch (error) {
    info.hidden = true;
    changes.hidden = true;
    message(status, "Odśwież stan, aby sprawdzić wynik operacji.", "warning");
    message(feedback, explain(error), "error");
    moveTo(feedback);
  } finally {
    busy = false;
    reload.disabled = false;
    info.inert = false;
    changes.inert = false;
  }
}

bindDates(from, to, "");
byId("reprice").addEventListener("input", clearQuote);
byId("reprice").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearQuote();
  const version = revision;
  message(quote, "Sprawdzamy dostępność…");
  try {
    const offer = await api("guestReprice", { ...access, from: from.value, to: to.value });
    if (version !== revision) return;
    if (!offer.available) {
      message(quote, "Brak wolnych miejsc. Wybierz inne daty lub zadzwoń.", "warning");
      return;
    }
    newPrice = offer.total;
    confirmChange.hidden = false;
    const delta = offer.total - current.total;
    message(quote, "Dotychczas " + asMoney(current.total) + ". Nowa cena " + asMoney(offer.total) +
      ". Różnica " + asMoney(delta) + ". Rozliczenie nastąpi na miejscu.");
  } catch (error) {
    if (version === revision) message(quote, explain(error), "error");
  }
});

const changeKey = attempt();
confirmChange.addEventListener("click", () => {
  if (newPrice === undefined) return;
  const input = { ...access, from: from.value, to: to.value, total: newPrice };
  void update(() => api("guestReschedule", input, changeKey(input)), "Termin został zmieniony.");
});
const cancelKey = crypto.randomUUID();
byId("cancel").addEventListener("click", () => {
  void update(() => api("guestCancel", access, cancelKey), "Sprawdź szczegóły anulowania powyżej.");
});
const paymentKey = crypto.randomUUID();
byId("pay").addEventListener("click", () => {
  void update(() => api("guestPayment", access, paymentKey), "Sprawdź aktualny status płatności i rezerwacji powyżej.");
});
byId("copy").addEventListener("click", async () => {
  const url = location.origin + location.pathname + "#" + new URLSearchParams(access);
  const manual = byId<HTMLInputElement>("private-link");
  try {
    await navigator.clipboard.writeText(url);
    manual.hidden = true;
    byId("copied").textContent = "Skopiowano prywatny link do tej rezerwacji.";
  } catch {
    byId("copied").textContent = "Skopiuj prywatny link poniżej. Nie udostępniaj go innym osobom.";
    manual.value = url;
    manual.hidden = false;
    manual.focus();
    manual.select();
  }
});
byId("print").addEventListener("click", () => window.print());
reload.addEventListener("click", refresh);
window.addEventListener("hashchange", () => location.reload());
window.addEventListener("pageshow", (event) => { if (event.persisted) void refresh(); });
void refresh();
