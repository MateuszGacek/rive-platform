# rivé · odbiór techniczny wersji lokalnej

**26 grudnia 2026 · do oceny przez właściciela.** [Uruchomienie](../../README.md#uruchomienie) · [Procedury i inwentarz danych](local-operations.md) · [Kryteria](local-release-acceptance.md) · [Lista GO / NO-GO](release-checklist.md)

## Co sprawdzić w produkcie

1. **Gość → recepcja.** Na stronie wybierz dwie wolne noce w Studio, złóż zamówienie testowe i zapisz prywatny link. Przyjmij zaliczkę w symulatorze. Po zalogowaniu do panelu znajdź tę osobę po nazwie. Zweryfikuj termin, cenę i wpłatę. Przy przyjeździe na dziś wykonaj meldunek.
2. **Pobyt → Day SPA → rachunek.** Wybierz Wejście, pakiet czterogodzinny i przykładową osobę. Przy wyjściu wskaż otwarty rachunek zameldowanego gościa. Na nim dodaj zamówienie z gastronomii. Sprawdź saldo, wpisz dopłatę i wymelduj. Zobacz, do której kolejki trafiła jednostka.
3. **Administracja i marketing.** Zmień cenę produktu i sprawdź nową wycenę. Zobacz wcześniejsze wpisy w raporcie. Opublikuj zmienioną kartę oferty. Na stronie gościa zobaczysz ją po odświeżeniu. Marketing może zmieniać treści i widzi łączne liczby rezerwacji i zapytań. Nie otworzy kart gości.

## Pokrycie 15 obszarów

Stan dotyczy [kart możliwości](capability-map.md). **Działa** oznacza przetestowany zakres lokalny, **część** wskazuje działającą część i pozostałą zależność, **odłożone** oznacza funkcję niedostępną. Kwoty, zasoby, limity pól, przykładowi pracownicy, treści i dane gości służą ocenie. Żaden wynik nie uruchamia usługi zewnętrznej.

Dowody w tabeli prowadzą do [testów transakcji](../../apps/api/src/core/core.test.ts) i [API](../../apps/api/src/http.test.ts), [przejścia przez aplikacje](../../tests/acceptance.spec.ts), [recepcji](../../tests/panel-workflows.spec.ts), [strony gościa](../../tests/web-workflows.spec.ts), [wydarzeń](../../tests/events.spec.ts) i [odtwarzania](../../scripts/recovery.mjs). Kody R i C odpowiadają scenariuszom poniżej.

| ID | Stan | Wejście i dowód | Granica lub zależność |
| --- | --- | --- | --- |
| WEB-01 | Część | Marketing → oferta, podgląd zdjęcia i publikacja z wersją, R08 | Jedna karta główna i opisy wydarzeń. Dalsze szablony zależą od docelowych treści. |
| WEB-02 | Działa | Strona główna → Noclegi, liczba osób, zdjęcie i cena, R01 | Dwa syntetyczne typy, zdjęcia [ilustracyjne](../../apps/web/PHOTOS.md). |
| WEB-03 | Część | Kontakt → Wiadomości w panelu, C04 | Skrzynka lokalna. Odpowiedzi e-mail wymagają dostawcy. |
| WEB-04 | Część | Wydarzenia → Marketing → podgląd, publikacja, konflikt edycji, wycofanie i ukrycie po terminie, test wydarzeń | Kontakt do recepcji. Koszyk biletowy czeka na zasady sprzedaży i zwrotów. |
| WEB-05 | Działa | Termin ze strony głównej → wspólna pula → zamówienie, R01 | Jedna jednostka na zamówienie. |
| WEB-06 | Część | Tytuły, opisy i zestawienie marketingowe, R07 | Lokalnie noindex. Google, reklamy i atrybucja wyłączone do decyzji o prywatności i budżecie. |
| CAT-01 | Część | Administracja → Cennik, wersje, zmiana przez dwóch operatorów, historia i minimum, test CAT-01 | Noc, minuta, pakiet, kawa i herbata. Sezony, kanały i pierwszeństwo taryf wymagają reguł. |
| CAT-02 | Działa | Potwierdzenie i historia warunków oraz cena zapisanej wizyty, R01, C03 | Zmiana warunków wymaga nowej wersji. Brak automatycznej zmiany przyjętego zamówienia. |
| BKG-01 | Działa | Noclegi → wybór dat i liczby osób, R01 | Czas obiektu i ponowne sprawdzenie przy zapisie. |
| BKG-02 | Działa | Panel → Noclegi, 14 nocy i przejście do rezerwacji, test kalendarza i R03 | Widok noc po nocy. Cały pobyt wymaga dostępności tej samej jednostki. |
| BKG-03 | Działa | WWW → zamówienie → blokada → wpłata → potwierdzenie, R01–R02 | Szybka wpłata symulowana. Przelew potwierdza recepcja. |
| BKG-04 | Działa | Nowa rezerwacja telefoniczna bez zaliczki, R02 i test panelu | Wymagana dostępność. |
| BKG-05 | Część | Noclegi → przydział, zamiana i blokada, test sąsiednich przyjazdów | Tylko Studio i Apartament, bez edycji struktury obiektu i domków do ustalenia zasobów. |
| BKG-06 | Część | Prywatny link i panel → zmiana, anulowanie, nadpłata, R02 i C03 | Brak osobnego automatu no-show dla noclegów. Rozliczenie nietypowej sytuacji przez obsługę. |
| EVT-01 | Część | Wspólny przepływ z WEB-04, test wydarzeń | Jedno źródło opisów i terminów. |
| EVT-02 | Część | Telefon do recepcji i zapis opłaty za masaż, R04 | Brak terminarza masażystów. Potrzebne zasady ich dostępności i kolizji. |
| EVT-03 | Odłożone | Pakiety z noclegiem wyłączone, [D-04](open-questions.md#d-04) | Potrzebne reguły rezerwacji wszystkich usług, zmian, przypisania ceny i anulowania. |
| EVT-04 | Część | Vouchery i wydarzenia → częściowe wykorzystanie, limit biletów, ograniczenie SPA, R05–R06 i test wydarzeń | Kwotowy voucher i sprzedaż biletów do rachunku. Sklep, vouchery usługowe i zwroty zależą od warunków i księgowości. |
| EVT-05 | Działa | Day SPA → wejście, przerwa, powrót i wyjście, R05 | Opłata za każdą rozpoczętą minutę to robocze zaokrąglenie do oceny. Pakiet 4 h z dopłatą minutową. |
| EVT-06 | Działa | Dostępność dnia na WWW → telefon → rezerwacja grupy i osobne wejścia, R05 | Odrębne plan i obecność. Wyjątki obsługuje recepcja. |
| CRM-01 | Odłożone | Brak łączenia tożsamości z systemami zewnętrznymi | Potrzebne źródła, zgody i reguły deduplikacji. |
| CRM-02 | Część | Potwierdzenie w przeglądarce z prywatnym linkiem i wydrukiem, C03 | Brak dostarczenia poza aplikacją. |
| CRM-03 | Część | Goście → historia, wyszukiwanie i szczegóły wizyty, R04, R07 | Historia według zapisanych rezerwacji bez automatycznego scalania osób po nazwisku. |
| CRM-04 | Część | Kontakt → zapis i wypisanie, C02 | Wyłącznie lokalna kolejka. Segmentacja, automatyzacja i wysyłka wymagają wyboru dostawcy i zasad. |
| OPS-01 | Działa | Rachunek przy rezerwacji lub wejściu, R04–R05 | Nocleg obciąża rachunek po potwierdzeniu. |
| OPS-02 | Działa | Rachunek → Gastronomia lub Dodaj pozycję, R04 i POS-01 | Ręczne pozycje oraz produkty z cennika. |
| OPS-03 | Działa | Historia → korekta z powodem i zachowanym oryginałem, R06 | Dokument wymagający uzgodnienia pozostaje do weryfikacji. |
| OPS-04 | Działa | Zamknięcie przy zerowych saldach, R04, R06 | Brak podłączenia kasy. |
| OPS-05 | Część | Zaliczka, nocleg, SPA i posiłki na jednym rachunku, R04–R05 | Brak łączenia dwóch odrębnych pobytów. Potrzebne potwierdzenie tożsamości i skutków dla dokumentów i korekt. |
| OPS-06 | Działa | Osobny rachunek wizyty albo obciążenie otwartego pobytu, R05 | Wybór przy zakończeniu indywidualnej wizyty. |
| OPS-07 | Część | Rachunek → zmiana podziału, zachowany płatnik i salda, R04 | Jedna pozycja dzielona między płatnika pierwotnego i jedną dodatkową osobę. Wielostronny podział wymaga dalszego modelu korekt. |
| OPS-08 | Działa | Szczegóły → meldunek i wymeldowanie, R04 | Wymeldowanie i rozliczenie są odrębne. |
| OPS-09 | Część | Raporty → metody, źródła i rozbieżności, R06 | Ręczne uzgodnienie bez danych z terminala. |
| POS-01 | Działa | Cennik → produkt, wersja, ilość i wycena na serwerze, test POS-01 | Dwa przykładowe produkty. Bez magazynu. |
| POS-02 | Działa | Gastronomia → rachunek, R04 i utrata odpowiedzi R06 | Bez wymiany z zewnętrznym POS. |
| POS-03 | Działa | Gastronomia → od razu gotówką lub kartą, test panelu | Sprzedaż i wpłata atomowe. Terminal symulowany. |
| HR-01 | Działa | Czas pracy → start, stop albo ręczny przedział przez północ, test panelu i API | Zakaz nakładających się przedziałów. |
| HR-02 | Działa | Własna historia czasu pracy, test panelu | Brak widoku całego zespołu. |
| HR-03 | Część | Edycja własnego wpisu, poprzednie dane w shift_history, test API | Powiadomienia zależą od zamknięcia okresu i roli kierownika. |
| HR-04 | Odłożone | Brak grafiku, [D-06](open-questions.md#d-06) | Potrzebne reguły obsady, podmian i kolizji usług. |
| HR-05 | Odłożone | Brak płac, D-06 | Stawki, prowizje, dostęp i eksport wymagają uzgodnienia poza publicznym repo. |
| HR-06 | Odłożone | Brak nieobecności, D-06 | Zależy od grafiku i odpowiedzialności za zmianę już zarezerwowanych usług. |
| FAC-01 | Działa | Wyjazd → Sprzątanie → status gotowości, R04 i R07 | Serwis widzi jednostki i terminy bez kart gości. |
| FAC-02 | Część | Noclegi → blokada do terminu i zdjęcie ręczne, test blokad | Alert dla istniejących zobowiązań. Brak odrębnego obiegu zleceń naprawy. |
| PAY-01 | Działa | Zaliczka, dopłaty, różni płatnicy i zwrot powiązany z wpłatą, R02, R04, R06 | Bez automatycznego zwrotu na voucher i transferów bankowych. |
| PAY-02 | Część | Zamknięty rachunek → dokument SIM, C06 | Rozróżnienie konsumenta i firmy. Brak prawnej faktury, automatycznej korekty dokumentu i KSeF. |
| INT-01 | Część | Potwierdzenie wpłaty kartą przez obsługę i symulator wpłaty WWW, R02, R04 | Brak terminala i odrębnego BLIK, wymagany wybór operatora. |
| INT-02 | Odłożone | Brak połączenia z kasą, tylko PAY-02 | Potrzebna weryfikacja modelu fiskalizacji przez księgowość. |
| FIN-01 | Część | Raporty → sprzedaż według kategorii i operacje źródłowe, R06 | Brak pakietów łączonych z podziałem przychodu między gałęzie. |
| FIN-02 | Część | Sprzedaż po korektach i wpłaty po zwrotach, R06 | Według czasu wpisu. Rozpoznanie według wykonania, baza netto/brutto i udziały czekają na zasady księgowe. |
| FIN-03 | Działa | Zakres dat w raportach administratora, R06–R07 | Dostęp do rachunku nie daje dostępu do raportów. |
| FIN-04 | Odłożone | Brak kalkulacji zysku i marż | Potrzebne źródła kosztów, przypisania i wersje kluczy podziału. |
| FIN-05 | Działa | Metody, zaliczki, korekty, zwroty, różnica i przejście do rachunku, R06 | Różnica przepływów w okresie może różnić się od bieżącego salda gości. |
| FIN-06 | Odłożone | Brak budżetu, prognoz i porównania okresów | Zależy od FIN-02, kosztów i definicji mierników. |
| IAM-01 | Działa | Logowanie e-mailem i hasłem, wylogowanie i odebranie sesji, R07 | Tylko lokalne konta generowane w setup. |
| IAM-02 | Część | Cztery role i aktywacja kont, R07 | Osobny supervisor i tożsamości agentów czekają na macierz uprawnień. |
| IAM-03 | Działa | [Polityka serwera](../../apps/api/src/access.ts) i odmowy bezpośrednio w API, R07 | Brak danych kadrowych i wynagrodzeń. |
| IAM-04 | Działa | Recepcja i admin → operacje oraz korekty, R06–R07 | Zakres roli roboczy. Ostateczne zatwierdzenie przed produkcją. |
| IAM-05 | Działa | Administracja → audyt, historia rachunku i wersje cen, R06–R07 | W widoku ostatnie 100 wpisów, polityka retencji otwarta. |
| INT-03 | Część | Booking.com → syntetyczny import, zmiana, anulowanie, konflikt i ręczne odnotowanie cen i puli, R03 | Bez dostępu do dostawcy. Dwukierunkowa synchronizacja należy do drugiego wydania. |
| INT-04 | Odłożone | Brak eksportu do księgowości | Potrzebne dokumenty, format i potwierdzony odbiorca. |
| INT-05 | Odłożone | Brak wysyłki e-mail, SMS i synchronizacji kalendarza | Potrzebny wybór dostawców, podstaw, potwierdzeń i obsługi awarii. |
| INT-06 | Odłożone | Brak aktywnych umów i eksportu od dostawców | Potrzebne warunki dostępu, wersje, limity, testy i plan wyjścia. |
| DAT-01 | Odłożone | Seed danych fikcyjnych, [D-12](open-questions.md#d-12) | Migracja realnych danych wymaga potwierdzenia potrzeby i zakresu. |
| DAT-02 | Część | Zasady → wniosek → Administracja → sprawdzenie wiadomości i chronionych zapisów, C04 | Przegląd bez fizycznego usunięcia. Terminy i realizacja praw wymagają zatwierdzenia. |
| ENG-01 | Część | Przerwa w API, ponowienie i [procedura awaryjna](local-operations.md#obsługa-i-awaria), R06, R08 | Próba techniczna. Potrzebna próba z zespołem obiektu. |
| ENG-02 | Część | Kontrola bazy, dziennik, restart kolejki i odtworzenie, R02, R10 | Alarmy, oddzielna zaszyfrowana kopia i cele czasowe wymagają środowiska. |
| ENG-03 | Działa | [Decyzja](../decisions/0001-product-and-technical-foundation.md), [brief](autonomous-build-brief.md) i działające procesy | Bez wyboru hostingu i publikacji zewnętrznej. |

## Pierwsza iteracja interfejsu · 26 grudnia 2026

**Kandydat po uwagach** `d0af4989e3110917eb03ed90358d146cf3eca49fe5c6732c59d2556c53aef376` · 103 pliki. [Weryfikacja siedmiu uwag](../design/owner-review.md) i [testy interakcji](../../tests/owner-review.spec.ts). Przebudowano WWW i panel, sprawdzono typy, lint, audyt zależności i 40 testów na lokalnym PostgreSQL, w tym 15 scenariuszy przeglądarkowych. Na zwykłych portach sprawdzono wycenę, logowanie recepcji i administratora oraz zmianę dnia w kalendarzu. Podgląd otrzymał nowe pliki statyczne z zachowaniem poprzednich zasobów potrzebnych w otwartych kartach. Próby na Chrome obejmowały emulację dotyku i ograniczenia animacji. Do oceny pozostały natywne urządzenia, inne silniki i czytniki ekranu.

## Dowody odbioru z 26 grudnia 2026 · pierwsza wersja

**Kandydat lokalny** `099dc77f85cfebfae098ddd67479cdcdf3f1d852fa1c2f33e8bd2a43029b99fb` z `pnpm run candidate`. SHA-256 obejmuje 101 plików roboczych z kodem, zasobami, testami, konfiguracją i lockfile. Opisy, pliki generowane i katalog lokalny są wyłączone. Brak publikacji Git.

- Samodzielny Node.js 24.22.3 LTS, pnpm 10.33.0, PostgreSQL 17.11, zainstalowany Chrome 159.0.8154.113. Czysta kopia z pustym node_modules, `pnpm install --frozen-lockfile --offline` z lokalnej pamięci pakietów, `pnpm run setup` na nowym klastrze i `pnpm run check`. Osiem wersjonowanych migracji aplikacji, osobne tabele uwierzytelniania zarządzany przez Better Auth i kolejka pg-boss. Druga próba na dotychczasowym klastrze z zachowaniem danych rive_local.
- Przed zmianą lokalnego logowania na e-mail i hasło uzyskano wynik 37/37, w tym 20 testów domeny na PostgreSQL, 5 przez HTTP i 12 w Chrome. Lint, TypeScript, Astro check i build przeszły. Po `pnpm start` sprawdzono 127.0.0.1 na zwykłych portach, w tym dwie noce, rzeczywiste lokalne MFA recepcji i admina, kalendarz i wylogowanie. Weryfikacja nie obejmuje fizycznego telefonu, czytnika ekranu, pełnego przeglądu przez pracowników ani połączeń z dostawcami.
- **R01–R03.** Dwaj niezależni goście konkurują o ostatnie Studio. Jedna blokada 1 000 zł, zaliczka 300 zł i jedna odmowa. 2 h dla płatności szybkiej, 24 h dla przelewu, brak przelewu na dziś. Ponowienie, ponowna sprzedaż, wpłata na czas zgłoszona później i konflikt importu zachowują pojedynczy przydział. Zmiana i anulowanie OTA nie usuwają zobowiązania bezpośredniego. Ręczna aktualizacja jest wpisem do rejestru.
- **R04–R06.** Nocleg 1 000 zł, masaż 80 zł i gastronomia 40 zł dały 1 120 zł. Po zaliczce pozostało 820 zł. Wpłaty 400 i 420 zł wyzerowały saldo. Osobno sprawdzono podział między osoby, korektę po zamknięciu, zwrot, brak podwójnego zapisu po utracie odpowiedzi i wyścig ze sprzedażą. Dwa uruchomienia procesu obsłużyły dwie różne zaległe blokady bez powtórzeń. SPA ma odrębne przyjścia i wyjścia, wyjątek pojemności 40, ostatni start 17 przy zamknięciu o 21, wcześniejsze zakończenie, dopłatę, pauzę i przekazanie 150 zł tylko na otwarty rachunek osoby w A01. Osobne testy obejmują zmianę cen, częściową realizację vouchera, ostatnie bilety, ograniczenie puli, czas pracy i gotowość pokoi.
- **R07–R09.** Dostęp do danych innego gościa, odwołany link, błędne pochodzenie, logowanie bez drugiego składnika, nieaktywne konto i niedozwolone operacje ról są odrzucane na serwerze. Konto marketingowe opublikowało ofertę z podglądu. Administrator opublikował i wycofał wydarzenie. Złożenie dwóch edycji z tym samym numerem wersji dało konflikt. Przy zatrzymanym API opublikowane treści i kontakt działały, zakup był zablokowany. Po restarcie odczytano bieżącą pulę. Ręczna inspekcja ekranów względem prywatnych wzorców i szkiców [WWW](../design/web-wireframes.md) oraz [panelu](../design/panel-wireframes.md). Sprawdzono szerokości od 320 do 1440 px, klawiaturę, fokus i automatyczne reguły axe dla reprezentatywnych ekranów.
- **R10.** Odtworzono 15 rezerwacji, 25 wpisów historii warunków, 30 operacji na rachunkach, 4 konta personelu i 2 dokumenty SIM. Porównano treść z referencjami, historią cen, sumą wpłat 405 700 gr i obciążeń 1 259 950 gr przed korektami. Próbna zmiana schematu i jej odwrócenie na kopii zachowały wynik. Czas samej lokalnej procedury wyniósł 393 ms na świeżym klastrze i 440 ms na klastrze projektu. Nie jest to prognoza czasu odtworzenia produkcji.
- **R11.** W odrębnej kopii zmieniono tylko `--button-primary` w [stylach wspólnych](../../packages/shared/src/style.css), przebudowano obie aplikacje i odwrócono zmianę. 27 kontroli dla strony, panelu i katalogu przy 390, 834 i 1440 px dało kolejno #264033, #582a6e i #264033. Kontrolki podstawowe mają min. 44 px, obrys fokusu 3 px i promień 6 px. Katalog sprawdza blokadę przycisków, Enter, Escape i powrót fokusu. Na stronie startowej brak ładowania React. Dwa żądania skryptów miały razem ok. 4,4 kB, ok. 2,1 kB gzip. Łączny odczyt zasobów w zimnej próbie Chrome to ok. 1,2 MB. Nie wykonywano testu obciążenia produkcyjnego.

### Zgodność lokalna oraz niezależny przegląd

| Kontrola | Wynik techniczny i granica |
| --- | --- |
| C01 | Rezerwacja w czystym profilu. Brak ciastek, localStorage, sessionStorage i żądań poza stroną i API. Wybór kategorii i wycofanie zgód na śledzenie nie dotyczą tej wersji, bo nie ma opcjonalnych skryptów. |
| C02 | Zamówienie nie tworzy zgody. Oddzielny zapis ma cel, kanał, wersję i czas. Wycofanie zatrzymało próbny wpis w kolejce. |
| C03 | Zgodność ceny i wersji z podsumowaniem, zachowana pierwsza cena przy zmianie dat, test niezmiennego tekstu [local-v1](../../apps/web/src/components/LocalV1.astro). Zmienione warunki katalogu wyłączają niezgodną ofertę. Wydruk PDF zawiera warunki bez klucza dostępu. |
| C04 | Wniosek testowy z formularza. Admin widzi jedną wiadomość do oceny i jedną chronioną rezerwację. Po oznaczeniu sprawdzenia historia i treść pozostały. Nieuprawniona rola otrzymała odmowę. Rzeczywista realizacja praw pozostaje wyłączona. |
| C05 | Linki stopki i warunki, świadome zaznaczenie pola, przycisk odpłatnego zamówienia, klawiatura, błędy i awaria. Automatyczna ocena nie przesądza o zgodności z WCAG. |
| C06 | Znana niższa cena 430 zł w historii, uwzględnienie ceny sprzed początku okna i odrzucenie starej wersji produktu. Wewnętrzne minimum obejmuje bieżącą cenę. Brak publicznych promocji i opinii. Symulowane dokumenty dla konsumenta i firmy, blokada duplikatu i niezgodnej zmiany. |
| C07 | [Inwentarz, reakcja na incydent i odtworzenie](local-operations.md). Odrębne przeglądy techniczne opisane poniżej. Kontrole produkcyjne pozostają otwarte. |

Przeglądy wykonali oddzielni agenci techniczni. Prowadzący odpowiadał za integrację i powtórne uruchomienie. To przegląd wewnętrzny bez zewnętrznej certyfikacji.

- Recenzent rdzenia sprawdził granice API, uprawnienia, migracje i odtwarzanie. Usunięto możliwość pominięcia ścieżki sprzedaży biletów i realizacji vouchera, wzmocniono ochronę sesji i aktywności roli. Zablokowano dziedziczenie obcych parametrów połączenia PostgreSQL i dodano kontrolę katalogu przed resetem bazy próbnej.
- Recenzent panelu sprawdził przebieg WWW i wykrył klucz w nagłówku wydruku. Recenzent WWW potwierdził to w kontrolnym PDF i zweryfikował poprawkę w kolejnym wydruku. Poprawiono też prezentację nadpłaty po anulowaniu. Klucz pozostaje w historii bieżącej karty do obsługi odświeżenia.
- Recenzent WWW sprawdził panel, obsługę wpłaty i ponowną wycenę. Zweryfikował też zmianę centralnego komponentu w odrębnej instalacji. W panelu naprawiono zasłanianie kalendarza na małym ekranie.
- Audyt zależności wskazał 9 ostrzeżeń w gałęzi optymalizacji SVG. [Ograniczenia wersji](../../pnpm-workspace.yaml) i lockfile przeszły test optymalizacji selektorów SVG, kompilację i `pnpm audit` bez znanych podatności. Przejrzano `pnpm licenses list --json`, w tym fonty OFL z licencjami w obu buildach oraz komponenty MPL i narzędzia libvips LGPL używane przy budowie. Przed dystrybucją wymagany przegląd docelowych praw i obowiązków.

## Następny odbiór

Właściciel ocenia przebieg z początku raportu, kolizję importu, przykładowy cennik i zakres ról. Kolejne zależności to zasady łączenia rachunków i korekt dokumentów, dostępność masaży i pakiety, definicje raportu zarządczego oraz weryfikacja dostępu do Booking.com. Wszystkie [bramki produkcyjne](release-checklist.md) pozostają zamknięte.
