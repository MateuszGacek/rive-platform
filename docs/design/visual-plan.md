# WWW gościa · plan nowej warstwy wizualnej

**Proposed — 2026-12-26.** Research, audyt działającej strony i plan pracy. Dokument nie otwiera implementacji ani POC. Każdy etap poniżej zaczyna się po osobnej zgodzie właściciela. [Brief wykonawczy dla Claude Code](visual-brief.md) · [Design system](design-system.md) · [Szkice WWW](web-wireframes.md)

## Wniosek

Strona wygląda na wygenerowaną z konkretnego powodu: kremowe tło, szeryfowy nagłówek i miedziany akcent to dziś domyślny styl modeli. Oficjalny skill Anthropic wymienia ten zestaw na pierwszym miejscu listy cech stron z AI. Sama animacja tego nie zmieni.

Kolejność prac: **światło, zdjęcia i typografia → jeden rozpoznawalny ruch (kostka) → ewentualnie 3D prawdziwego obiektu.**

## Co pokazał audyt

Chrome, 1440×900 i 390×844, strony `/`, `/noclegi/`, `/day-spa/`, `/kontakt/`.

| Obserwacja | Dowód | Co z tym zrobić |
| --- | --- | --- |
| Paleta i kroje są podręcznikowym „AI look” | Tło `#F5F1E8` przy `#F4F1EA` wskazanym w skillu Anthropic. Lora i DM Sans, miedź `#9A643E`, etykiety wersalikami, strzałki w linkach | Zostawić markową paletę, zmienić **role**: Forest Green jako tło scen, Ivory jako światło i tekst |
| CSS gasi najmocniejszy zasób strony | `forest.webp` to ciepły dom świecący o zmierzchu. Filtr `saturate(.48) sepia(.17)`, odbicie i jasna mgła robią z niego szarobeżowy kadr. Na telefonie niemal znika | Usunąć filtr, odbicie i mgłę. Potrzebny jest też **nowy kadr**: w próbie bez filtrów jasny tytuł wchodzi na oświetlone okna i traci czytelność |
| Miedź jest spoza potwierdzonej palety | `--copper` w `style.css`, brak w siedmiu kolorach marki | Oak `#C2A37D` na Forest Green ma kontrast 4,74:1. Na Ivory tylko 2,11:1, więc działa jako akcent wyłącznie na ciemnym tle |
| Trzy różne lewe krawędzie na stronie głównej | Logo i oferty 64 px, Pakiety 120,5 px, formularz 192 px (desktop) | Jedna siatka. Tytuł jest dodatkowo wcięty o 4,8 px względem formularza |
| Noclegi i Day SPA to ten sam blok dwa razy | Zdjęcie, nagłówek, opis, kreska, strzałka | Różna skala, kadr i rytm |
| Po pierwszym kliknięciu znika miejsce, zostaje formularz | `/noclegi/` nie ma dużego zdjęcia, zdjęcia ofert mają 244 px szerokości | Kontynuacja sceny z poprzedniej strony |
| Zdjęcia nie pokazują rivé | Pięć zdjęć z Unsplash, [źródła](../../apps/web/PHOTOS.md). Na hero widać numer domu „139” | Największe ograniczenie efektu premium, patrz „Decyzje” |

Obrazy na stronie głównej ważą łącznie około 1,06 MB, z czego hero 638 KB. Jest tu miejsce na oszczędności przed dodaniem ruchu.

## Jak powstają strony z rolek

Nie widziałem konkretnych filmów, więc opisuję najczęściej publikowany proces.

1. **Skill i referencje.** Zrzuty dobrych stron, plik z zasadami stylu, jeden pomysł przewodni.
2. **Dwa obrazy.** Klatka początkowa i końcowa z generatora, np. Nano Banana 2.
3. **Film między nimi.** Kling 3.0 lub Veo 3.1, zwykle 4–7 s, z wyłączonym „enhance prompt”.
4. **Klatki przewijane scrollem.** FFmpeg tnie film na 120–180 plików WebP, a `canvas` rysuje je przy przewijaniu. To daje wrażenie 3D bez modelu 3D.
5. **Pętla zrzutów.** Agent ogląda wynik na telefonie i desktopie, poprawia i powtarza.

Koszt tego efektu: jeden z autorów podaje 6,4 MB na 120 klatek i wynik Lighthouse 91 na desktopie, 78 na telefonie. To pomiar autora, bez surowych danych. Rolki pokazują pierwsze przewinięcie na dużym ekranie, a nasz gość ma jeszcze zarezerwować nocleg z telefonu.

**Triki warte przeniesienia**

- Najpierw plan stylu i pytanie „czy taki sam projekt powstałby dla dowolnego hotelu?”, dopiero potem kod.
- Kilka kierunków obok siebie jako statyczne kadry, wybór, dopiero potem ruch.
- Jeden mocny moment na stronę. Pojawianie się każdej sekcji przy przewijaniu wygląda szablonowo.
- Krytyka konkretnego fragmentu zamiast „zrób bardziej premium”.
- Zdjęcie oferty płynnie powiększa się w nagłówek następnej strony.
- Osobny kadr na telefon zamiast przyciętego desktopu.

## Skille i narzędzia

| Narzędzie | Rola | Decyzja |
| --- | --- | --- |
| [frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) | Kierunek wizualny | **Tak.** Jedyny skill, który ustala wygląd |
| [Impeccable](https://github.com/pbakaus/impeccable) | Krytyka, audyt, 63 reguły wykrywające „slop” | **Tak**, najmocniejszy na istniejących stronach. Instalacja w profilu użytkownika, na start bez automatycznego hooka |
| [Skille Emila Kowalskiego](https://github.com/emilkowalski/skills) | Krzywe, czasy i przegląd animacji | **Tak**, od etapu 3 |
| [Taste Skill](https://github.com/Leonxlnx/taste-skill) | Kierunek wizualny | **Nie równolegle.** Reguły skilli ustalających wygląd bywają sprzeczne |
| [Skille GSAP](https://github.com/greensock/gsap-skills) | Oficjalne wzorce GSAP | Tylko jeśli wybierzemy GSAP. Biblioteka i wszystkie wtyczki są darmowe |
| Playwright i axe | Zrzuty, regresja, dostępność | Już w repo |

| Technika | Do czego w rivé | Koszt i ocena |
| --- | --- | --- |
| CSS 3D | Kostka w kadrze zdjęciowym | Zero bibliotek. **Tak** |
| Natywne View Transitions między stronami | Morfing zdjęcia i pełnoekranowa kostka | Zero bibliotek. Chrome 126, Safari 18.2, Firefox 162. Starsze przeglądarki przechodzą zwyczajnie. **Tak** |
| Animacje CSS sterowane scrollem | Delikatna głębia w hero | Chrome 115, Safari 26, Firefox 159. **Tak, oszczędnie** |
| [Interlude](https://github.com/codrops/interlude) (Codrops) | Gotowa kostka dla Astro, MIT | Około 37 kB, ale wymaga ClientRouter. **Tylko wzorzec ruchu**, patrz niżej |
| Lenis | Płynny scroll | Na razie nie, ingeruje w przewijanie i blokadę tła w oknach |
| Klatki z filmu | „Wejście” z lasu do pokoju | Megabajty na telefonie. Opcja, najlepiej z prawdziwego ujęcia |
| Gaussian splatting ([Spark](https://github.com/sparkjsdev/spark)), GLB, Three.js | Spacer po prawdziwym wnętrzu | Dopiero z nagraniem obiektu. Etap 5 |

**Ryzyko znalezione w kodzie.** ClientRouter z Astro zapisuje własny stan w `history.state`. Nasza strona trzyma tam klucz do prywatnej rezerwacji (`privateAccess` w `forms.ts`) i zastępuje cały stan przy wejściu z linku. Router uruchamia też skrypty stron tylko raz, więc formularze wymagałyby przebudowy inicjalizacji. Natywne przejścia zachowują zwykłe ładowanie stron i omijają oba problemy.

## Kierunki do porównania

**A · Światło w lesie (rekomendowany).** Wieczór w lesie i ciepłe okno. Ciemna zieleń prowadzi przez stronę, a Ivory pojawia się tam, gdzie jest światło: w tekście i formularzu dat. Pełny kadr na wejściu, noclegi szeroko, SPA jako detal wody. Jasne tło zostaje w miejscach wypełniania danych.

**B · Cztery ściany.** Kostka staje się pomysłem na stronę. Gość jest **w środku** pokoju i obraca głowę: łóżko, okno na las, woda, ogień. Każda ściana to zdjęcie z podpisem i zwykłym linkiem. Bardziej charakterystyczny i trudniejszy na telefonie.

**Kontrola · Obecny układ po naprawie.** Oryginalne światło, jedna siatka, nowe kroje. Pokazuje, ile daje sama korekta.

**Typografia.** Do próby [Brygada 1918](https://fontsource.org/fonts/brygada-1918): polski krój, licencja OFL, pełne polskie znaki, wersja zmienna, dostępny w tym samym źródle co obecne fonty. Porównać go z jednym krojem bezszeryfowym w roli nagłówka. Formularze i kwoty zostają w czytelnym sansie. Krój ustawiamy tylko na WWW, żeby nie zmienić panelu.

## Kostka: trzy próby

| Próba | Jak działa | Co ma rozstrzygnąć |
| --- | --- | --- |
| K1 · Zdjęcie jako kostka | Noclegi i Day SPA na sąsiednich ścianach jednej ramy, obrót o 90°, około 0,5 s | Czy efekt jest premium przy piątym użyciu |
| K2 · Wnętrze kostki | Kamera w środku, obracają się ściany pokoju | Czy gość czuje się „w miejscu”, a nie w galerii |
| K3 · Cała strona | Przejście Strona główna ↔ Noclegi ↔ Day SPA jako obrót ekranu, Wstecz obraca w drugą stronę | Efekt z filmu, bez przebudowy formularzy |

Punkt odniesienia dla każdej próby: zwykłe przejście i morfing zdjęcia. K3 działa tylko po kliknięciu wskazanych linków. Wysłanie formularza dat, `/rezerwacja/`, kotwice i linki zewnętrzne przechodzą bez efektu. W K3 perspektywę trzeba wpisać funkcją `perspective()` w klatkach animacji, bo właściwość na elemencie nadrzędnym [w testach CSS-Tricks nie działała](https://css-tricks.com/why-isnt-my-3d-view-transition-working/). Szew między ścianami i Safari pozostają do sprawdzenia w próbie.

## Porównanie z załączonym researchem

Własny research i audyt powstały przed tym porównaniem, choć załączniki były widoczne w wiadomości od początku.

| Temat | Załączony materiał | Ustalenie końcowe |
| --- | --- | --- |
| Kolejność: statyczny kadr, potem ruch | Tak | **Zgoda** |
| Filtry hero, powtórzone bloki, ogólne teksty | Hipotezy bez podglądu | **Potwierdzone na ekranie.** Samo zdjęcie filtrów nie wystarczy, trzeba zmienić kadr |
| Kolor | Główna rola Ivory i Forest Green | **Zmiana.** Ivory jako tło utrwala „AI look”. Odwracamy role |
| Typografia | Sprawdzić obecne kroje, ewentualnie inny szeryf | **Zmiana.** Lora i DM Sans do wymiany, konkretny kandydat |
| Pełnoekranowa kostka | Odradzana przez formularze i różną wysokość stron | **Warta próby.** Przy natywnym przejściu formularz ładuje się normalnie, a specyfikacja opisuje zrzut ekranu, nie całej wysokości strony |
| ClientRouter | Odłożyć | **Zgoda**, z mocniejszym powodem: klucz rezerwacji w `history.state` |
| Skille | frontend-design i Impeccable | **Zgoda**, plus skille Emila do ruchu i zasada jednego skilla od wyglądu |
| Proces z rolek | Brak opisu klatek z filmu | **Uzupełnione** razem z kosztem na telefonie |
| GSAP | Selektywnie | Pierwsza wersja bez GSAP |
| Warunki techniczne i testy użyteczności | Rozbudowane | Przejęte w skróconej formie do [briefu](visual-brief.md) |

## Plan pracy

| Etap | Co powstaje | Kiedy przechodzimy dalej |
| --- | --- | --- |
| **0 · Przygotowanie** | Zgoda na skille, lista zdjęć, trzy referencje ze wskazaniem, co z nich bierzemy | Odpowiedzi z sekcji „Decyzje” |
| **1 · Statyczne kierunki** | A, B i kontrola: strona główna i `/noclegi/`, telefon i desktop, te same treści. Osobny lokalny podgląd, bez zmian w działającej stronie | Wybierasz jeden kierunek |
| **2 · Próby ruchu** | Morfing zdjęcia, K1, K2, K3 na wybranym kierunku, z nagraniami | Wybierasz jeden efekt albo żaden |
| **3 · Wdrożenie** | Tokeny WWW, strona główna, Noclegi, Day SPA, Kontakt. Potem wybrany ruch | Pełna ścieżka rezerwacji i `pnpm check` przechodzą |
| **4 · Szlif** | Impeccable, przegląd animacji, telefon, wydajność, aktualizacja design systemu | Twój odbiór |
| **5 · Opcjonalnie 3D** | Spacer po wnętrzu lub ujęcie sterowane scrollem | Prawdziwe nagranie obiektu i osobna decyzja |

**Granice jakości.** Rezerwacja i linki działają bez ruchu i podczas niego. Przy ograniczonej animacji obrót znika. Hero na telefonie do 200 KB, nowy JavaScript na efekty do 5 KB w etapie 3. To proponowane budżety. Cele terenowe: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1.

## Decyzje właściciela

1. **Zdjęcia.** Czy są prawdziwe zdjęcia lub film z rivé? Bez nich etap 1 powstanie na zdjęciach poglądowych, a publikacja poczeka na materiał. Obrazy AI udające istniejące pokoje odradzam: wprowadzają gościa w błąd, a od 2 sierpnia 2026 [realistyczne obrazy miejsc mogą wymagać oznaczenia](https://aiimagelabel.eu/eu-ai-labelling-law). Konkretny przypadek sprawdzić z prawnikiem.
2. **Zakres zmiany.** Obecny układ WWW jest zatwierdzonym wzorcem. Kierunki A i B od niego odchodzą.
3. **Start etapu 1** razem z instalacją frontend-design i Impeccable.

## Źródła i pewność

- **Sprawdzone bezpośrednio:** kod repo, zrzuty strony, treść skilla Anthropic, README Impeccable, Taste, GSAP, Emila i Interlude, [dane zgodności MDN](https://github.com/mdn/browser-compat-data), kontrasty policzone z HEX.
- **Relacje autorów:** [Chase AI](https://chaseai.io/blog/claude-code-nano-banana-2-3d-scroll-websites), [Mejba Ahmed](https://www.mejba.me/blog/3d-scroll-animations-ai-claude-code). Porównania skilli: [Paralect](https://www.paralect.com/skills/top-design-skills), jedna próba na skill, i [Codex Design](https://codexdesign.io/guides/anti-ai-slop-design-skills), bez testów. Oba serwisy sprzedają własne usługi.
- **Przejścia:** [Codrops Interlude](https://tympanus.net/codrops/2026/10/07/interlude-astro-page-transitions/), [CSS-Tricks](https://css-tricks.com/cross-document-view-transitions-part-1/), [Astro](https://docs.astro.build/en/guides/view-transitions/), [specyfikacja CSS](https://drafts.csswg.org/css-view-transitions-1/).
- **Niesprawdzone:** działanie kostki w rivé i w Safari, wygląd na fizycznym telefonie, wpływ na liczbę rezerwacji. Nie znalazłem rzetelnego badania łączącego animacje hotelowych stron z rezerwacjami.
