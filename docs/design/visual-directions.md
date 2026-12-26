# WWW gościa · kierunki wizualne, etap 1

**Etap 1 zatwierdzony przez właściciela 2026-12-26:** instalacja frontend-design i Impeccable, statyczne kierunki A, B i kontrola na zdjęciach poglądowych. **Confirmed, 2026-12-26:** właściciel wybrał kierunek A, a po próbach ruchu zlecił dodanie go do projektu. [Plan](visual-plan.md) · [Brief](visual-brief.md)

Wszystkie wersje mają te same zdjęcia, fakty i drogi do rezerwacji. Kolory pochodzą z [potwierdzonej palety](design-system.md).

## A · Światło w lesie

| Element | Decyzja |
| --- | --- |
| Zasada | Okno. Jasne jest tylko to, co świeci: tekst i miejsca, w których gość działa |
| Kolor | Forest Green jako noc, Warm Ivory jako światło, Oak Wood jako ciepły akcent na zieleni |
| Krój | Brygada 1918 w nagłówkach, Hanken Grotesk w tekście i formularzach |
| Układ | Pełny kadr domu o zmierzchu, który przechodzi w tło strony. Formularz i oferty to szyby rozdzielone ciemnymi szprosami, ostre rogi, jedna lewa krawędź |
| Telefon | Osobny kadr na rozświetlony szczyt domu, tytuł w ciemnej części, formularz od razu pod nim |

## B · Cztery ściany

| Element | Decyzja |
| --- | --- |
| Zasada | Gość stoi w środku pokoju. Ściana na wprost i ściany boczne prowadzą do części rivé |
| Kolor | Water Reflection jako chłodne światło dnia, Forest Green w tekście i akcjach, Ivory w polach |
| Krój | Archivo o zmiennej szerokości, jak napis na ścianie |
| Układ | Pokój w perspektywie CSS 3D. Rzut z góry pokazuje, na którą ścianę patrzysz, i działa jako nawigacja. Noclegi to narożnik dwóch ścian: Studio i Apartament |
| Telefon | Ściana na wprost i wąski skrawek ścian bocznych jako zapowiedź obrotu |

## Kontrola · obecny układ po naprawie

Ta sama kolejność i jasne tło. Zdjęcie bez filtrów i odbicia, jedna lewa krawędź, nowe kroje, bez miedzi, kresek i etykiet wersalikami.

## Wynik porównania · wybrano A

**Rekomendacja: A.** Najmocniejszy pierwszy kadr na telefonie i desktopie, a formularz widać bez przewijania. Kostkę z B można dołożyć w etapie 2 jako przejście.

| | Zyskujemy | Oddajemy |
| --- | --- | --- |
| A | Nastrój i rozpoznawalność od pierwszego ekranu | Lekkość jasnej strony. Efekt zależy od dobrego zdjęcia o zmierzchu |
| B | Najbardziej własny pomysł, naturalne miejsce na kostkę | Zdjęcia są mniejsze i zniekształcone. Na telefonie widać głównie jedną ścianę |
| Kontrola | Najmniejsza zmiana względem zatwierdzonego układu | Nadal kremowe tło, które detektor Impeccable oznacza jako typowe dla AI |

**Sprawdzone w Chrome:** szerokości 320, 390, 768, 1024 i 1440 px bez poziomego przewijania. Axe bez błędów na 390 i 1440 px. Najniższy zmierzony kontrast tytułu: A 3,8:1 na telefonie i 8,3:1 na desktopie, B 10:1, kontrola 5:1.

**Niesprawdzone:** Safari i Firefox, fizyczny telefon, prawdziwy kalendarz i dane z API, bardzo długie treści z panelu, reakcje gości. Menu mobilne, formularze i część linków są atrapami.

**Podgląd.** Pliki leżą w ignorowanym `.local/visual-study`. W tym katalogu: `python3 -m http.server 4330 --bind 127.0.0.1`, potem http://127.0.0.1:4330/.

## Etap 2 · próby ruchu na kierunku A

Podgląd z nagraniami: http://127.0.0.1:4330/m/ (ten sam lokalny serwer).

**Rekomendacja: K3**, obrót całej strony między głównymi pozycjami menu. Formularz, wybór noclegu i rezerwacja działają bez obrotu.

| Próba | Ocena |
| --- | --- |
| K3 · obrót całej strony, 700 ms | Najbliżej pomysłu „Kostka przy zmianie widoku”. Układ A zostaje bez zmian. Przy częstym przechodzeniu może się dłużyć |
| Morfing zdjęcia, 460 ms | Najspokojniejszy i najszybszy. Działa tylko, gdy zdjęcie jest widoczne na obu stronach. W pozostałych przypadkach zostaje zwykłe przenikanie |
| K2 · środek kostki, 760 ms | Pasuje do wnętrza domu, ale zastępuje dwa zdjęcia jednym kadrem z przyciskami |
| K1 · kostka ze zdjęć, 560 ms | Najbardziej przypomina zwykłą karuzelę |

**Technika:** natywne View Transitions i CSS 3D, bez bibliotek i Three.js. Skrypt K3 i morfingu ma 2 KB przed kompresją. Bez obsługi przeglądarki albo bez JavaScriptu linki działają zwyczajnie.

**Sprawdzone w Chrome dla K3 i morfingu:** Wstecz i Dalej odwracają kierunek, pozycja przewinięcia po Wstecz wraca, a formularz, kotwica i odświeżenie nie uruchamiają ruchu. Przy ograniczonym ruchu nie ma animacji. W trzech osobnych pierwszych przejściach żadna klatka nie trwała dłużej niż 17 ms.

**Sprawdzone dla K1 i K2:** szybkie kliknięcia, klawiatura, ograniczony ruch, brak poziomego przewijania od 320 do 1440 px, axe bez błędów na 390 i 1440 px.

**Niesprawdzone:** Safari, Firefox, fizyczny telefon, połączenie z prawdziwym formularzem i `privateAccess()`.

## Etap 3 · wdrożenie lokalne

**Confirmed, 2026-12-26:** właściciel zlecił dodanie kierunku i ruchu do projektu według rekomendacji.

- **Wygląd:** [site.css](../../apps/web/src/styles/site.css) ustawia ciemne tło, kroje i kolory wyłącznie dla strony gościa. Panel korzysta nadal ze wspólnych tokenów bez zmian. Oak jest kolorem głównej akcji na WWW, Forest w panelu.
- **Cztery ściany:** strona główna, Noclegi, Kontakt, Day SPA. Obrót uruchamia link albo Wstecz i Dalej. Wyszukiwarka, rezerwacja i zasady zmieniają się od razu.
- **Wyłączenie efektu:** usuń [turn.js](../../apps/web/public/turn.js), [turn.css](../../apps/web/src/styles/turn.css) i ich dwa wiersze w [Site.astro](../../apps/web/src/layouts/Site.astro). Strony działają bez niego.
- **Prywatność:** `no-referrer` ukrywa przed skryptem adres poprzedniej strony. Strona przekazuje więc sam numer ściany przez `sessionStorage` i usuwa go przy wejściu na następną. Prywatny klucz rezerwacji nie jest odczytywany.
- **Pułapka:** minifikator CSS zamienia skrót `animation` bez nazwy na `none`. Czas i krzywa są zapisane osobno, a [test](../../tests/web-turn.spec.ts) sprawdza kąt obrotu w połowie ruchu.
- **Lista dozwolonych skryptów:** [static.ts](../../apps/api/src/static.ts) pomijał skrypt stojący po pustym znaczniku `<script src>`. Poprawiono wyrażenie, zasady CSP bez zmian.
- **Światła:** przy bezpośrednim wejściu dom na zdjęciu rozjaśnia się raz, przez 1,5 s.

**Do odbioru · Proposed:** nowe teksty na stronie głównej, nagłówek „Ile zostajesz, tyle płacisz” w Day SPA oraz Kontakt jako czwarta ściana.

**Sprawdzone w Chrome:** 43 testy, w tym rezerwacja, wpłata, zmiana i anulowanie, awaria API i odtworzenie bazy. Axe bez błędów na wszystkich stronach przy 390 i 1440 px, a na głównych także przy 320, 768 i 1024 px. Bez poziomego przewijania.

**Niesprawdzone:** Safari, fizyczny telefon, wolne łącze i odbiór przez gości. Podgląd korzysta ze zdjęć poglądowych.

## Etap 4 · od zmierzchu do rana

**Confirmed, 2026-12-26:** po obejrzeniu wersji z etapu 3 właściciel uznał kostkę za udaną, a wygląd stron za słaby, i zlecił przebudowę całej strony gościa oraz pokazanie jej lokalnie. Zgodził się też na pobranie ośmiu zdjęć z Unsplash. Ten etap zastępuje układ i kolory z etapu 3. Kostka zostaje bez zmian.

**Pomysł:** jeden pobyt na jednym przewinięciu. Zmierzch przed domem, wejście przez okno do pokoju, wybór pokoju, Day SPA, noc przy ognisku i napis „Dzień dobry” wschodzący zza drzew.

- **Światło ścian:** strona główna ma zmierzch, Noclegi drewno, Kontakt mgłę, Day SPA wodę. Ustawia je `tone` w [Site.astro](../../apps/web/src/layouts/Site.astro).
- **Sceny przewijania:** sam CSS w [site.css](../../apps/web/src/styles/site.css). Bez obsługi w przeglądarce, przy ograniczonym ruchu i na ekranie niższym niż 620 px strona jest zwykłą kolumną z tą samą treścią.
- **Prawdziwe dane:** pokoje pokazują cenę za noc dla dat z formularza. [Kalkulator Day SPA](../../apps/web/src/components/SpaPrice.astro) liczy tak jak rozliczenie wyjścia i pobiera stawki z API. Gdy API nie odpowiada, ceny znikają, a treść zostaje.
- **Pułapka:** minifikator CSS skleja `animation-timeline` ze skrótem `animation` w zapis, którego przeglądarka nie czyta. Oś czasu jest w osobnej regule, a [test](../../tests/web-home.spec.ts) sprawdza działanie scen.

**Do odbioru · Proposed:** nowe teksty, w tym „Przyjeżdżacie we dwoje czy we czworo?” i „Plany czasem się zmieniają”, oraz podział zdjęć na Studio i Apartament.

**Sprawdzone w Chrome:** 47 testów. Axe bez błędów przy 320, 390, 768, 1024 i 1440 px. Kontrast tekstu zmierzony na zdjęciach w kluczowych miejscach stron. Litery częściowo zasłonięte przez drzewa w „Dzień dobry” i „Recepcja rivé” są zamierzone.

**Niesprawdzone:** Safari, Firefox, fizyczny telefon, wolne łącze i odbiór przez gości.

## Poranek w Beskidach

**Confirmed · właściciel, 2026-12-26.** Poprzedni wariant był zbyt ciemny. Zachowujemy podział pakietów, rozjaśniamy WWW i przebudowujemy kontakt oraz wybór pobytu. Rezerwacja otwiera się w oknie z podsumowaniem. Zakres noclegów odpowiada [ofercie Cezara na Booking.com](https://www.booking.com/hotel/pl/centrum-naturystyczne-cezar-bielsko.pl.html) według publicznej listy typów pokoi odczytanej 2026-12-26. Dla dwóch osób są cztery warianty pokoju (podstawowy, Standard, Deluxe i z widokiem na ogród), studio i domek z jedną sypialnią. Apartament i większy domek mieszczą do sześciu osób.

**Proposed.** Jasne tło, leśna zieleń i dzienne fotografie zastępują zmierzch na pierwszym ekranie. Formularz kontaktowy uwzględnia temat zapytania. Zdjęcia, liczba jednostek i stawki są poglądowe. Dostępność wynika z lokalnego kalendarza.

**Open question.** Do potwierdzenia pozostają rzeczywiste zasoby, taryfy i zdjęcia dla poszczególnych typów.

**Proposed · stopka, 2026-12-26.** Po uwadze właściciela o wyglądzie stopki wspólny układ WWW łączy kontakt z recepcją, nawigację, newsletter i powrót na górę. Znak rivé pojawia się między warstwami fotografii lasu.

**Proposed · druga wersja stopki, 2026-12-26.** Właściciel wskazał problemy z użytecznością. Na szerokości 1440 px poprzednia panorama zajmowała 432 z 751 px. Zastąpiliśmy ją wąskim kadrem, żeby zmieścić bezpośredni kontakt, terminy i pomoc. [NN/g](https://www.nngroup.com/articles/footers/) opisuje szukanie kontaktu i dalszej nawigacji na końcu strony. [Poziom 511](https://www.poziom511.pl/) i [Hotel Skalite](https://hotelskalite.pl/) pokazują dane recepcji obok informacji o pobycie. Przegląd publicznych stron z 2026-12-26. Telefon w rivé działa w trybie symulacji.
