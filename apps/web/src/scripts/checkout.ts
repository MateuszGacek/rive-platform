import { api, ApiError, type Inputs, type Offer } from "@rive/shared";
import { localV1 } from "../local-v1";
import {
  asDate,
  asMoney,
  byId,
  explain,
  message,
  moveTo,
  initPeriod,
  attempt,
} from "./forms";

const groups: Partial<Record<Offer["pool"], string>> = {
  cabin: "cabins",
  chalet: "cabins",
  studio: "studio",
  apartament: "apartament",
};
const rooms = {
  studio: [
    "studio.webp",
    "32 m² · Aneks kuchenny, klimatyzacja i widok na góry",
  ],
  apartament: ["suite.webp", "Dwa duże łóżka podwójne i rozkładana sofa"],
  cabin: ["cabin.jpg", "18 m² · Taras, patio i widok na góry"],
  chalet: ["chalet.jpg", "70 m² · Duże łóżko podwójne i dwie rozkładane sofy"],
  garden: ["standard.jpg", "Widok na ogród i bardzo duże łóżko podwójne"],
  standard: ["garden.jpg", "Duże łóżko podwójne i prywatna łazienka"],
  double: ["double.jpg", "Duże łóżko podwójne i dostęp do Wi-Fi"],
  deluxe: ["room.webp", "36 m² · Aneks kuchenny i widok na dziedziniec"],
};

async function bookStay() {
  const { form, from, to, guests } = await initPeriod();
  const status = byId("search-status");
  const order = byId<HTMLFormElement>("order");
  const checkout = byId<HTMLDialogElement>("checkout");
  const results = byId("results");
  const list = byId("list");
  const filters = byId("filters");
  const options = filters.querySelectorAll("button");
  function filterOffers(active: string) {
    for (const option of options)
      option.setAttribute("aria-pressed", String(option.value === active));
    for (const item of list.querySelectorAll("article")) {
      item.hidden = active !== "all" && item.dataset.group !== active;
    }
  }
  for (const option of options)
    option.addEventListener("click", () => filterOffers(option.value));
  const submit = order.querySelector("button")!;
  const feedback = byId("order-status");
  const requestId = attempt();
  let selected: Offer | undefined;
  let revision = 0;
  let pending = false;
  checkout.querySelector("button")!.addEventListener("click", () => {
    if (!pending) checkout.close();
  });
  checkout.addEventListener("cancel", (event) => {
    if (pending) event.preventDefault();
  });
  function reset() {
    revision++;
    selected = undefined;
    filters.hidden = true;
    list.replaceChildren();
    byId("period-label").textContent = "Wybierz termin";
    message(status, "Sprawdź dostępność po zmianie kryteriów.");
    checkout.close();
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
    const period = {
      from: from.value,
      to: to.value,
      guests: Number(guests.value),
    };
    const dates = asDate(period.from) + " – " + asDate(period.to);
    message(status, "Sprawdzamy dostępność…");
    try {
      const { offers, sameDay } = await api("availability", period);
      if (revision !== version) return;
      byId("period-label").textContent = dates;
      const available = offers.filter((offer) => offer.available);
      message(
        status,
        available.length
          ? ""
          : "Brak wolnych noclegów. Zmień daty lub liczbę gości.",
        "warning",
      );
      const preferred = new URLSearchParams(location.search).get("pool");
      available.sort(
        (a, b) => Number(b.pool === preferred) - Number(a.pool === preferred),
      );
      for (const offer of available) {
        const card = byId<HTMLTemplateElement>("row").content.cloneNode(
          true,
        ) as DocumentFragment;
        card.querySelector("article")!.dataset.group =
          groups[offer.pool] ?? "rooms";
        const [file, description] = rooms[offer.pool];
        const photo = "/images/" + file;
        card.querySelector("img")!.src = photo;
        card.querySelector(".features")!.textContent = description;
        card.querySelector("h3")!.textContent = offer.name;
        card.querySelector(".capacity")!.textContent =
          "Do " + offer.capacity + " osób";
        card.querySelector(".price strong")!.textContent = asMoney(offer.total);
        card.querySelector(".quote")!.textContent =
          asMoney(offer.nightly) +
          " za noc, zaliczka " +
          asMoney(offer.deposit);
        const choose = card.querySelector("button")!;
        choose.setAttribute("aria-label", "Wybierz " + offer.name);
        choose.addEventListener("click", () => {
          if (pending) return;
          selected = offer;
          byId("selected").textContent = offer.name;
          byId("stay").textContent =
            dates + " · " + guests.selectedOptions[0].textContent;
          byId("total").textContent = asMoney(offer.total);
          byId("deposit").textContent = asMoney(offer.deposit);
          byId("remaining").textContent = asMoney(offer.total - offer.deposit);
          byId("bank-option").hidden = sameDay;
          byId("same-day").hidden = !sameDay;
          order.querySelector<HTMLInputElement>("[name=terms]")!.checked =
            false;
          if (sameDay)
            order.querySelector<HTMLInputElement>("[value=fast]")!.checked =
              true;
          byId<HTMLImageElement>("preview").src = photo;
          byId("quick-price").textContent = asMoney(offer.total);
          checkout.showModal();
          checkout.scrollTop = 0;
          submit.disabled = false;
          message(feedback, "");
          byId("selected").focus({ preventScroll: true });
        });
        list.append(card);
      }
      for (const option of options) {
        option.hidden =
          option.value !== "all" &&
          !list.querySelector('[data-group="' + option.value + '"]');
      }
      filters.hidden = available.length < 2;
      filterOffers("all");
    } catch {
      if (revision !== version) return;
      message(
        status,
        "Nie udało się sprawdzić dostępności. Spróbuj ponownie lub zadzwoń do recepcji.",
        "error",
      );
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
      from: from.value,
      to: to.value,
      guests: Number(guests.value),
      method: field("method") === "fast" ? "fast" : "transfer",
      terms: localV1.version,
      total: selected.total,
      pool: selected.pool,
      name: field("name"),
      email: field("email"),
      phone: field("phone") || undefined,
      arrivalTime: field("arrivalTime") || undefined,
    };
    pending = true;
    form.inert = true;
    order.inert = true;
    message(feedback, "Zapisujemy rezerwację…");
    try {
      const { booking, token } = await api(
        "guestReserve",
        input,
        requestId(input),
      );
      location.assign(
        "/rezerwacja/#" + new URLSearchParams({ id: booking.id, token }),
      );
    } catch (error) {
      pending = false;
      form.inert = false;
      order.inert = false;
      if (error instanceof ApiError && error.status === 409) {
        submit.disabled = true;
        filters.hidden = true;
        list.replaceChildren();
        message(
          status,
          "Wybierz ponownie termin i sprawdź dostępność.",
          "warning",
        );
        message(
          feedback,
          error.message + " Sprawdź dostępność ponownie.",
          "error",
        );
      } else {
        message(feedback, explain(error), "error");
      }
      moveTo(feedback);
    }
  });
  await search();
}

void bookStay();
