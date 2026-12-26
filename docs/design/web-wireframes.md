# WWW gościa · szkice funkcjonalne

**Confirmed — 2026-12-26.** Zatwierdzony wzorzec WWW wyznacza kompozycję, hierarchię i paletę. [Design system](design-system.md) · [Próby odbioru](../product/local-release-acceptance.md) · [Reguły gościa](../discovery.md) · [Day SPA](../product/reception-discovery.md#potwierdzenie-rezerwacji-przez-www)

**Proposed — lokalny przebieg.** Układ czytany od góry, kolumny oddzielone kreską pionową. Pierwszy link omija nawigację. Każdy ekran ma powrót przez logo i stały dostęp do kontaktu i warunków.

```text
Desktop
[rivé | Retreats & Forest Spa]        [Noclegi   Day SPA   Pakiety   Kontakt] [Sprawdź dostępność]
┌──────────────────────────────────── las i dom wypoczynkowy ──────────────────────────────────┐
│      Zatrzymaj się                                                                          │
│      bliżej natury.                                                                         │
│      [Przyjazd   ↓ | Wyjazd   ↓ | Goście  ↓ | Sprawdź dostępność →]                          │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
[zdjęcie wnętrza | Noclegi →]                       [zdjęcie strefy wody | Day SPA →]
[Pakiety i warunki wizyty]                          [Kontakt i osobny zapis na newsletter]
[Wydarzenia, tylko gdy opublikowano przyszłe terminy]
[data, godzina i cena | tytuł, opis | Zapytaj o bilety]
[Warunki rezerwacji | Prywatność | Cookies | Pomoc | Oznaczenie lokalnej wersji]

Tablet                                      Telefon
[rivé   Noclegi Day SPA Kontakt    Menu]     [rivé                   Menu]
[hasło na zdjęciu]                          [hasło na zdjęciu]
[przyjazd | wyjazd | goście | sprawdź]      [przyjazd | wyjazd]
[wnętrze | SPA]                             [goście   | sprawdź]
[opis →  | opis →]                          [wnętrze + opis →] [SPA + opis →]
```

| Ekran | Desktop i tablet | Telefon i obsługa klawiaturą |
| --- | --- | --- |
| Nocleg | Daty i goście → dostępne typy i ceny pobytu → wybrana oferta, dane kontaktowe, sposób wpłaty i zgoda na wersję warunków obok podsumowania brutto, zaliczki i dopłaty → zamówienie z obowiązkiem zapłaty. | Jedna kolumna. Po edycji dat wygaszamy wycenę. Podsumowanie i warunki przed akcją. W dniu przyjazdu dostępna szybka płatność. |
| Rezerwacja z linku | Termin, typ, cena i status → termin zaliczki, lokalna symulacja → ponowny odczyt stanu, potwierdzenie i możliwość zapisania. Wydruk obejmuje przypisaną wersję warunków bez prywatnego klucza. | Link ograniczony do tej rezerwacji. Klucz w bieżącym wpisie historii karty. Osobny przycisk kopiowania linku. Akcje i status w kolejności czytania. Przy odmowie dostęp do kontaktu. |
| Day SPA | Zdjęcie i zasady obok wyboru dnia → wynik dla co najmniej jednej osoby i aktualne ceny za osobę (minuta, pakiet 4 godz.) → telefon do recepcji, która ustala godzinę i liczebność grupy. | Zasady, data, wynik z cenami ogłaszany na żywo, numer i „Zadzwoń”. Edycja daty i błąd usuwają poprzednie ceny. Bez wyboru godziny przez WWW. |
| Wydarzenia na stronie | Pod pakietami lista nadchodzących wydarzeń. Data i godzina w Polsce, cena biletu, nazwa, opis i link do kontaktu z recepcją. Brak obietnicy dostępności. | Jedna kolumna. Bez nadchodzących publikacji sekcja pozostaje ukryta. Awaria API nie blokuje odczytu ostatniej statycznej publikacji. |
| Marketing → Wydarzenia | Pod edytorem oferty sekcja dla każdego wydarzenia. Nazwa, termin i cena z katalogu, stan publikacji i wersja, edycja opisu, podgląd tekstu, jawne „Opublikuj” lub „Wycofaj ze strony”. | Etykiety nad kontrolkami. Komunikat zapisu przy danym wydarzeniu. Przy konflikcie wersji zachowujemy wpisany tekst i proponujemy ponowne pobranie danych. |
| Kontakt i prywatność | Dane recepcji, wiadomość, osobna dobrowolna zgoda newslettera z możliwością wycofania, linki do informacji prawnych. | Pola nad akcją. Komunikat przy formularzu i zachowanie danych po błędzie. Lokalne dane przykładowe i symulacje wyraźnie oznaczone. |

**Proposed — stany.** Przy odczycie widoczny postęp. Brak wolnego terminu umożliwia zmianę dat. Przy konflikcie po wyborze oferty wymagana nowa wycena. Przy awarii API pozostają opisy, zdjęcia, kontakt i statyczne zasady, a zakup czeka na ponowne sprawdzenie. Przy niepewnym zapisie należy zweryfikować stan przed ponowieniem. Blokada oczekująca na zaliczkę, wygaśnięcie i opłacona rezerwacja mają osobne komunikaty. Fokus po przejściu trafia do wyniku lub pierwszego błędnego pola. Menu ma nazwę i stan rozwinięcia.
