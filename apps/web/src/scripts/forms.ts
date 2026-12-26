import { api, ApiError } from "@rive/shared";

// Chrome snapshots the URL for PDF footers before the beforeprint event.
// Consume capabilities on entry and keep them only in this history entry.
export function privateAccess(key: "token" | "unsubscribe") {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has(key)) {
    const secret = new URLSearchParams({ [key]: fragment.get(key) ?? "" });
    if (key === "token") secret.set("id", fragment.get("id") ?? "");
    history.replaceState({ capability: secret.toString() }, "", location.pathname);
  }
  return new URLSearchParams(history.state?.capability ?? "");
}

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing element: " + id);
  return element as T;
}

export function asMoney(amount: number) {
  return (amount / 100).toLocaleString("pl-PL", { style: "currency", currency: "PLN" });
}

export function asDate(day: string) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("pl-PL", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Warsaw",
  });
}

export function plusDays(day: string, count: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function message(element: HTMLElement, text: string, tone = "info") {
  element.dataset.tone = tone;
  element.hidden = !text;
  element.textContent = text;
}

export function explain(error: unknown) {
  return error instanceof ApiError && error.status > 0
    ? error.message
    : "Nie udało się połączyć z recepcją. Sprawdź stan przed ponowieniem próby.";
}

export function moveTo(element: HTMLElement) {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "start" });
}

export function bindDates(from: HTMLInputElement, to: HTMLInputElement, minimum: string) {
  function render() {
    if (from.value) {
      to.min = plusDays(from.value, 1);
      if (to.value && to.value < to.min) to.value = to.min;
    }
    for (const field of [from, to]) {
      const label = field.parentElement?.querySelector(".selected-day");
      if (label) label.textContent = field.value ? asDate(field.value) : "";
    }
  }
  from.min = minimum;
  from.addEventListener("change", render);
  to.addEventListener("change", render);
  window.addEventListener("pageshow", render);
  render();
}

export async function today() {
  try {
    return (await api("clock", {})).today;
  } catch {
    // Default date only. The booking operation always rechecks against the API.
    return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });
  }
}

export async function initPeriod() {
  const form = byId<HTMLFormElement>("termin");
  const from = form.elements.namedItem("from") as HTMLInputElement;
  const to = form.elements.namedItem("to") as HTMLInputElement;
  const guests = form.elements.namedItem("guests") as HTMLSelectElement;
  guests.closest("label")?.addEventListener("click", (event) => {
    if (!event.isTrusted || guests.contains(event.target as Node) || !guests.showPicker || guests.disabled) return;
    event.preventDefault();
    guests.focus({ preventScroll: true });
    guests.showPicker();
  });
  const query = new URLSearchParams(location.search);
  const day = await today();
  if (!from.value) from.value = query.get("from") ?? "";
  if (!from.value || from.value < day) from.value = day;
  if (!to.value) to.value = query.get("to") ?? "";
  if (!to.value || to.value <= from.value) to.value = plusDays(from.value, 2);
  if (/^[1-6]$/.test(query.get("guests") ?? "")) guests.value = query.get("guests")!;
  bindDates(from, to, day);
  return { form, from, to, guests };
}

// Retain the same key across an ambiguous response, even after a retry click.
export function attempt() {
  let payload: string | undefined;
  let key = crypto.randomUUID();
  return (body: object) => {
    const next = JSON.stringify(body);
    if (next !== payload) key = crypto.randomUUID();
    payload = next;
    return key;
  };
}

export function bindInquiry(
  id: string,
  run: (fields: Record<string, string>, key: string) => Promise<string>,
) {
  const form = byId<HTMLFormElement>(id);
  const feedback = form.querySelector<HTMLElement>("[role=status]")!;
  const button = form.querySelector("button")!;
  let requestId = attempt();
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const fields = Object.fromEntries(new FormData(form)) as Record<string, string>;
    button.disabled = true;
    message(feedback, "Zapisujemy…");
    try {
      const notice = await run(fields, requestId(fields));
      form.reset();
      requestId = attempt();
      message(feedback, notice, "success");
    } catch (error) {
      message(feedback, explain(error), "error");
    } finally {
      button.disabled = false;
    }
  });
}
