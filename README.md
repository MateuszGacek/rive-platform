# rivé Platform

**Lokalna wersja do oceny · 26 grudnia 2026.** [Wyniki i zakres](docs/product/local-release-report.md) · [Instrukcja operacyjna](docs/product/local-operations.md) · [Decyzje przed premierą](docs/product/release-checklist.md)

## Uruchomienie

Użyj samodzielnego Node.js 24 LTS, pnpm 10.33.0 i PostgreSQL 17 z narzędziami w PATH. Do testów w przeglądarce potrzebny jest zainstalowany Google Chrome. Uruchom w katalogu repozytorium jako zwykły użytkownik.

```sh
pnpm install --frozen-lockfile
pnpm run setup
pnpm build
pnpm start
```

- [Strona gościa](http://127.0.0.1:4321/) · wybierz Studio na dwie wolne noce. Złóż zamówienie testowe, skopiuj prywatny link i zasymuluj zaliczkę. Do próby zameldowania wybierz przyjazd na dziś.
- [Panel](http://127.0.0.1:5173/) · w drugim terminalu uruchom `pnpm run konto reception`. Polecenie wyświetla lokalny adres, hasło i bieżący kod. Przy drugim kroku odśwież sam kod przez `pnpm run code reception`. Role do wyboru to `reception`, `admin`, `housekeeping` i `marketing`. Wyloguj się przez menu konta przed zmianą roli.
- **Recepcja** · znajdź rezerwację w sekcji Rezerwacje, zamelduj gościa, otwórz Rachunek, dodaj zakupy, przyjmij dopłatę, zamknij rachunek i wymelduj. Zobacz zmianę w sekcji Sprzątanie. Dla wejścia bez noclegu wybierz Day SPA.
- **Administracja** · sprawdź raport i operacje źródłowe. W Marketingu zmień opis i zdjęcie, a następnie opublikuj lokalnie i odśwież stronę gościa. [Katalog komponentów](http://127.0.0.1:5173/catalog.html) · [OpenAPI](http://127.0.0.1:3100/api/openapi.json).

`pnpm run setup` tworzy osobny klaster i losowe dane logowania w ignorowanym katalogu `.local/`. Kolejne uruchomienia zachowują dane. Używaj dokładnie adresów 127.0.0.1. Po zatrzymaniu aplikacji przez Ctrl+C bazę możesz zatrzymać przez `pg_ctl -D .local/postgres -m fast -w stop`. Kolejne `pnpm start` ją uruchomi. Po zmianach kodu zatrzymaj aplikacje, powtórz setup i build. Pełny odbiór uruchamia `pnpm run check` na osobnej bazie testowej.

**Tylko dane fikcyjne.** Nie wklejaj haseł, kodów, linków gości ani zawartości `.local/` do zgłoszeń. Nie podawaj prawdziwych danych w formularzach. Płatności, dokumenty, kontakt i kanał Booking.com są lokalnymi symulacjami. Nie ma połączenia z kasą, operatorem płatności, pocztą ani zewnętrznym systemem rezerwacji.

This repository is the version-controlled product and engineering workspace for **rivé**, a hospitality and wellness business in Bielsko-Biała. The objective is to understand the business, make traceable decisions, and build reliable software incrementally with AI coding agents under human ownership.

## Start here

- [Documentation index](docs/README.md) — what information belongs where.
- [Product vision](docs/product/vision.md) — confirmed intent and assumptions to validate.
- [Discovery notes](docs/discovery.md) — business questions, findings and research leads.
- [Decision process](docs/decisions/README.md) — how significant trade-offs are recorded.
- [Agent instructions](AGENTS.md) — rules for AI-assisted work.

## Working agreement

We plan the **whole product at a high level** and specify **only the next valuable, reviewable slice** in detail. User-provided business input outranks AI suggestions. Proposals are not decisions.

The repository is **public**. Never commit guest or employee records, personal information, access credentials, internal financial figures, or other confidential business data. Use anonymized examples instead.
