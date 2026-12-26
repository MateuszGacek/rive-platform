import { api, ApiError, type Inputs, type Offer } from "@rive/shared";
import { localV1 } from "../local-v1";
import { asDate, asMoney, byId, explain, message, moveTo, initPeriod, attempt } from "./forms";

async function bookStay() {
  const { form, from, to, guests } = await initPeriod();
  const status = byId("search-status");
  const order = byId<HTMLFormElement>("order");
  const checkout = byId("checkout");
  const results = byId("results");
  const list = byId("list");
  const submit = order.querySelector("button")!;
  const feedback = byId("order-status");
  const requestId = attempt();
  let selected: Offer | undefined;
  let revision = 0;
  let pending = false;
  function reset() {
    revision++;
    selected = undefined;
    list.replaceChildren();
    byId("period-label").textContent = "Wybierz termin";
    message(status, "Sprawdź dostępność po zmianie kryteriów.");
    checkout.hidden = true;
  }
  form.addEventListener("input", reset);
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    form.inert = false;
    order.inert = false;
    pending = false;
    order.reset();
    void search();
  });

  async function search() {
    reset();
    const version = revision;
    const period = { from: from.value, to: to.value, guests: Number(guests.value) };
    const dates = asDate(period.from) + " – " + asDate(period.to);
    message(status, "Sprawdzamy dostępność…");
    try {
      const { offers, sameDay } = await api("availability", period);
      if (revision !== version) return;
      byId("period-label").textContent = dates;
      const available = offers.filter((offer) => offer.available);
      message(status, available.length ? "" : "Brak wolnych noclegów. Zmień daty lub liczbę gości.", "warning");
      for (const offer of available) {
        const card = byId<HTMLTemplateElement>("row").content.cloneNode(true) as DocumentFragment;
        card.querySelector("img")!.src = offer.pool === "studio" ? "/images/studio.webp" : "/images/suite.webp";
        card.querySelector("h3")!.textContent = offer.name;
        card.querySelector(".capacity")!.textContent = "Maksymalnie " + offer.capacity + " os.";
        card.querySelector(".price strong")!.textContent = asMoney(offer.total);
        card.querySelector(".quote")!.textContent = asMoney(offer.nightly) + " za noc, zaliczka " + asMoney(offer.deposit);
        const choose = card.querySelector("button")!;
        choose.setAttribute("aria-label", "Wybierz " + offer.name);
        choose.addEventListener("click", () => {
          if (pending) return;
          selected = offer;
          byId("selected").textContent = offer.name;
          byId("stay").textContent = dates + " · " + guests.selectedOptions[0].textContent;
          byId("total").textContent = asMoney(offer.total);
          byId("deposit").textContent = asMoney(offer.deposit);
          byId("remaining").textContent = asMoney(offer.total - offer.deposit);
          byId("bank-option").hidden = sameDay;
          byId("same-day").hidden = !sameDay;
          order.querySelector<HTMLInputElement>("[name=terms]")!.checked = false;
          if (sameDay) order.querySelector<HTMLInputElement>("[value=fast]")!.checked = true;
          checkout.hidden = false;
          submit.disabled = false;
          message(feedback, "");
          moveTo(byId("selected"));
        });
        list.append(card);
      }
    } catch {
      if (revision !== version) return;
      message(status, "Nie udało się sprawdzić dostępności. Spróbuj ponownie lub zadzwoń do recepcji.", "error");
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (pending) return;
    void search();
    moveTo(results);
  });

  order.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!selected || pending) return;
    const values = new FormData(order);
    const field = (name: string) => String(values.get(name) || "").trim();
    const input: Inputs["guestReserve"] = {
      from: from.value, to: to.value, guests: Number(guests.value),
      method: field("method") === "fast" ? "fast" : "transfer", terms: localV1.version,
      total: selected.total, pool: selected.pool,
      name: field("name"), email: field("email"),
      phone: field("phone") || undefined, arrivalTime: field("arrivalTime") || undefined,
    };
    pending = true;
    form.inert = true;
    order.inert = true;
    message(feedback, "Zapisujemy rezerwację…");
    try {
      const { booking, token } = await api("guestReserve", input, requestId(input));
      location.assign("/rezerwacja/#" + new URLSearchParams({ id: booking.id, token }));
    } catch (error) {
      pending = false;
      form.inert = false;
      order.inert = false;
      if (error instanceof ApiError && error.status === 409) {
        submit.disabled = true;
        list.replaceChildren();
        message(status, "Wybierz ponownie termin i sprawdź dostępność.", "warning");
        message(feedback, error.message + " Sprawdź dostępność ponownie.", "error");
      } else {
        message(feedback, explain(error), "error");
      }
      moveTo(feedback);
    }
  });
  await search();
}

void bookStay();
