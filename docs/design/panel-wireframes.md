# Panel rivé · układ i przebiegi przed implementacją

**Proposed · 2026-12-26.** Podstawa to prywatna, zaakceptowana koncepcja recepcji, [system komponentów](design-system.md), [reguły recepcji](../product/reception-discovery.md) i [odbiór R01–R11](../product/local-release-acceptance.md). Wartości i plan dnia wynikają z danych obiektu. Poniższe szkice pokazują hierarchię i działania.

## Recepcja · Dziś

```text
Desktop
┌─────────────────┬──────────────────────────────────────────────────────────┐
│ rivé            │ Obiekt                      Szukaj…    Alerty    Konto   │
│ Wellness Retreat├──────────────────────────────────────────────────────────┤
│                 │ Dziś w rivé | data         [Wejście] [+ Nowa rezerwacja] │
│ • Dziś          │ Przyjazdy    Wyjazdy    SPA na miejscu    Za 7 dni       │
│ Rezerwacje      ├──────────────────────────┬───────────────────────────────┤
│ Noclegi         │ Plan na dziś             │ Status pokoi  [filtry]        │
│ Day SPA         │ termin · sprawa · status │ jednostka · ikona · status    │
│ Goście          │ wejście → wizyta         │ …                             │
│ Rachunki        │ konflikt → uzgodnij      ├───────────────────────────────┤
│ Sprzątanie      │ przyjazd → rezerwacja    │ Wybrana rezerwacja · status  │
│ Raporty         │ wyjazd → pobyt           │ pokój / termin / goście       │
│ Marketing       │ zadanie → sprzątanie     │ kod              [Szczegóły]  │
└─────────────────┴──────────────────────────┴───────────────────────────────┘

Tablet                                   Telefon
┌─────────────────────────────────────┐  ┌──────────────────────────┐
│ ☰ Obiekt    Szukaj…  Alerty  Konto  │  │ ☰  rivé   Alerty  Konto │
│ Dziś w rivé / data                  │  │ Szukaj…                 │
│ [Wejście] [+ Nowa rezerwacja]       │  │ Dziś w rivé / data      │
│ Przyjazdy  Wyjazdy  SPA  Za 7 dni   │  │ [Wejście] [+ Rezerwacja]│
│ Plan dnia / sprawy do uzgodnienia   │  │ Przyjazdy   Wyjazdy     │
│ Status pokoi / filtry               │  │ SPA         Za 7 dni    │
│ Wybrana rezerwacja → szczegóły      │  │ Plan → Pokoje → Wybór   │
└─────────────────────────────────────┘  └──────────────────────────┘
```

W wąskim oknie menu otwiera się z nagłówka i oddaje fokus po zamknięciu. Lista pokoi zmniejsza liczbę kolumn, filtry zawijają się. Po wybraniu zadania, pokoju lub wyniku wyszukiwania dostępny jest ten sam szczegół. Przy braku rezerwacji pokaż następny krok. Nie twórz przykładowego zadania dla pustego dnia.

## Nawigacja i odpowiedzialność

E-mail i hasło → weryfikacja drugiego składnika → pierwszy dostępny widok roli. Wygaśnięcie sesji zamyka widok danych. Każda czynność podlega ponownej kontroli na serwerze. Menu oraz wyniki wyszukiwania obejmują wyłącznie dozwolone dane. Konto zawiera rolę i wylogowanie.

| Wejście | Lista i działanie | Szczegół i wynik |
| --- | --- | --- |
| Dziś, Rezerwacje, Goście | Szukaj po gościu, kodzie lub pokoju. Nowa rezerwacja → nocleg telefoniczny albo Day SPA. | Termin, liczba gości, typ, dane kontaktowe → zapis → karta z warunkami, statusem i rachunkiem. Gość → historia pobytów. |
| Noclegi | Status jednostek i przyjazdy → karta rezerwacji → meldunek → wymeldowanie. | Przydział i gotowość, niezależne przejście do rachunku, po wyjeździe zadanie sprzątania. |
| Rezerwacje · Booking.com | Identyfikator zewnętrzny → import, zmiana lub anulowanie. Osobna czynność rejestracji ręcznej aktualizacji ceny i puli. | Kolizja pokazuje zobowiązanie do uzgodnienia, bez ponownego zajęcia pokoju. Zmiana lub anulowanie wykorzystuje ten sam identyfikator. |
| Day SPA | Telefon → godzina i długość lub wejście bez rezerwacji. Plan, próg i obecność w osobnych polach. | Ostrzeżenie → jawna decyzja. Osobne wejście i zakończenie dla każdej osoby → czas i pozycja na rachunku. |
| Rachunki i gastronomia | Otwórz rachunek z karty lub wyszukaj gościa. Dopisz usługę lub zakup. | Pozycje, przypisania, wpłaty i saldo → rozdziel, przyjmij część, rozlicz, zamknij. Korekta wskazuje oryginał, powód i kwotę. |
| Sprzątanie, czas pracy | Jednostki i zadania lub własna zmiana. | Zmiana stanu → odświeżona gotowość albo godziny pracy. |
| Raporty i administracja | Uprawnione zestawienie sprzedaży, wpłat i korekt, zarządzanie dostępem. | Oddzielne sumy i odsyłacze do źródeł według roli. Zmiana dostępu wymaga potwierdzenia. |
| Marketing | Edycja opisu i zdjęcia → podgląd → publikacja lokalna. | Widoczne rewizja i wynik. Brak danych gości i pracowników. |

## Wspólny wzorzec widoku roboczego

```text
Desktop / tablet                         Telefon
Tytuł · szukaj / filtr       [Działanie] Tytuł           [Działanie]
Lista → identyfikator · termin · status  Szukaj / filtr
      → karta lub dialog                 Identyfikator · status
        nagłówek · kontekst · zamknij    Termin → karta na całą szerokość
        szczegóły / formularz 2 kolumny  Szczegóły / formularz 1 kolumna
        wynik · [Wróć] [Zapisz]           Wynik · [Wróć] [Zapisz]
```

Powrót zachowuje filtr i kontekst wybranej sprawy. Formularze mają widoczne etykiety, czytelny fokus i klawiaturową drogę wyjścia. Wąski ekran układa dane pionowo. Kwoty pokazują walutę, terminy czas obiektu, a wszystkie symulacje mają jawne oznaczenie.

| Stan | Zachowanie |
| --- | --- |
| Ładowanie / brak danych | Podaj sprawdzany zakres. Rozróżnij pustą listę i brak wyników wyszukiwania. |
| Błąd / utrata połączenia | Zachowaj formularz, ogłoś błąd, umożliw odświeżenie. Przy niepewnym zapisie sprawdź wynik przed ponowieniem. |
| Konflikt / niepewna wpłata | Zachowaj oryginał i odniesienie do sprawy. Pokaż dalszy krok, odśwież saldo, zachowaj klucz ponowienia operacji. |
| Sukces | Po potwierdzeniu przez serwer pokaż aktualną kartę, obecność, saldo lub rewizję oraz krótki komunikat dla czytnika. |

## Rozszerzenie po pierwszym odbiorze lokalnym · 2026-12-26

**Proposed.** [Wspólna pula, rachunek pobytu i uprawnienia](../product/capability-map.md). Uzupełnienia w dotychczasowych sekcjach zachowują nawigację roli i wspólne stany formularzy.

```text
Noclegi · desktop                         Tablet i telefon
Status pokoi                              Status pokoi
Wolne noclegi | [Pierwszy dzień]          Wolne noclegi
[Poprzednie] [Dziś] [Następne]             [Pierwszy dzień] [Dziś]
7 dni × 2 rzędy kart                      Nawigacja tygodniami
Data | Studio · 1 | Apartament · 0        Karty w 3 lub 1–2 kolumnach
            ↓ wybierz dzień i typ         ↓
Nowa rezerwacja · dane wstępne → odczyt dla całego pobytu → potwierdź

Day SPA → osoba → aktywna wizyta          Marketing → Zestawienie
[Rachunek wizyty ▾]                       Rezerwacje WWW | Zapytania
lub [gość · pokój · pobyt]                Na telefonie jedna kolumna
[Zakończ wizytę]                          Edycja oferty | Podgląd
Wynik → rachunek docelowy                 Na telefonie edycja nad podglądem
```

- Recepcja i administracja widzą liczby wolnych jednostek na każdą noc. Brak miejsc wyłącza wybór. Zmiana zakresu odrzuca spóźnione odpowiedzi. Przy błędzie dostępne jest ponowienie odczytu. Wybrany typ i dzień otwierają formularz z jedną nocą, a potwierdzenie wymaga sprawdzenia konkretnego pobytu.
- Przy wyjściu domyślną pozycję otrzymuje rachunek wizyty. Inny cel można wybrać wyłącznie z otwartych rachunków zameldowanych gości noclegowych. W razie kolizji zachowaj wybór i pokaż błąd. Otwórz rachunek wskazany przy potwierdzonym zakończeniu.
- Marketing i administracja widzą wyłącznie łączną liczbę aktywnych potwierdzonych rezerwacji WWW oraz zapytań z formularza. Wynik zerowy, ładowanie i błąd odczytu są rozróżniane. Niedostępność zestawienia nie blokuje edycji oferty.

### Administracja · wnioski o dane · C04

```text
Adres · rodzaj wniosku             [Oznacz jako sprawdzony] / Sprawdzony
Symulacja lokalna · wiadomości do weryfikacji | chronione rezerwacje i rachunki
```

W wierszu wniosku pokaż liczby wiadomości kontaktowych do oceny i chronionych rezerwacji z historią rozliczeń. Na telefonie status i działanie przechodzą pod treść. Przegląd odnotowuje sprawdzenie i pozostawia dane bez zmian. Osobna weryfikacja obejmuje tożsamość i okresy przechowywania.

### Cennik i gastronomia · CAT-01, POS-01

```text
Administracja → Cennik              Rachunek otwarty → [Gastronomia]
Produkt · jednostka · cena [Zmień]  [Produkt i cena ▾] [Liczba sztuk]
    [Nowa cena w zł] [Zapisz cenę]  [Płatnik] [Rachunek / gotówka / karta]
    [Anuluj]                         Suma · [Dodaj do rachunku]
    ↓ wynik i aktualna cena          ↓ historia · pozycja i ewentualna wpłata
```

Edytor cen jest dostępny wyłącznie w administracji. Przy zmianie pokaż zakres obowiązywania i pozostaw wcześniej zapisane kwoty. Na rachunku zachowaj osobne działanie „Dodaj pozycję” do ręcznego wprowadzenia kwoty. W gastronomii wylicz sumę na podstawie wybranego produktu i liczby sztuk. Przy braku produktów lub błędzie odczytu pozostaw drogę powrotu do rachunku, a po zmianie ceny wymagaj sprawdzenia aktualnej wartości przed sprzedażą. Na telefonie pola przechodzą do jednej kolumny.
