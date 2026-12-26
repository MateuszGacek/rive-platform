# Rivé — owner review feedback

**2026-12-26 · first local evaluation.** Confirmed feedback from Mateusz; collect here during review. Do not start a parallel implementation or change the running preview while he evaluates unless explicitly authorized.

- [x] **Public navigation:** navbar remains sticky during scroll, with restrained premium motion (smooth transition/spacing as appropriate), no content jump or obscured anchors; mobile menu remains usable. Respect reduced-motion preference.
  Sticky, cień po przewinięciu, kotwica Pakiety i menu przy 390 px. Test wyłączenia animacji. [Dowód](../../tests/owner-review.spec.ts)
- [x] **Focus styling:** replace distracting browser-default focus rings with centrally styled, visible focus-visible states consistent with Rivé's color and spacing tokens. Retain accessible keyboard focus, contrast and navigability; do not remove focus globally. Focus is an accessibility requirement, not merely SEO.
  Wspólny obrys 2 px i kontrastowa otoczka. Test Tab, Escape i powrotu do pola. [Dowód](../../tests/acceptance.spec.ts)
- [x] **Dropdowns:** replace generic browser visual appearance with centrally reusable branded select/dropdown components, including all variants and states. Preserve keyboard input, accessible names and screen-reader behavior; use appropriate native behavior where accessibility demands it without default-looking presentation.
  Natywny select ze stylizowanym menu base-select w Chrome. W pozostałych przeglądarkach styl pola i systemowa lista. Test wyboru 3 osób klawiaturą i wyceny. [Dowód](../../tests/owner-review.spec.ts)
- [x] **Date/calendar control:** replace default calendar picker appearance with shared custom Rivé date/date-range component, consistent with the accepted visual design. Cover opening/closing, date navigation, available/unavailable dates, selection, manual/keyboard entry, errors, mobile touch, locale and focus return. Do not change reservation rules to achieve presentation.
  Kalendarz PL, ograniczenia min/max i kolejności dat, strzałki, zmiana miesiąca, wpis ręczny, odrzucenie 30 lutego i wybór dotykiem. Dostępność oferty sprawdza istniejące API po wyborze zakresu. [Dowód](../../tests/owner-review.spec.ts)

Acceptance: verify the actual guest booking flow, navigation on scroll and mobile, keyboard focus/selection, and consistency of shared components with the current reference. Avoid separate ad hoc implementations per screen. Further owner feedback will be added to this note before the next implementation run.

- [x] **Global component consistency:** apply focus, select/dropdown, date/calendar and shared interaction styling everywhere in public WWW and the staff/admin panel, including forms, filters and popups; do not fix only the visible page.
  Sprawdzone formularze WWW, panelu, administracji i katalogu. Wspólny kalendarz także dla części daty w polach z godziną. [Dowód](../../tests/panel-workflows.spec.ts)
- [x] **Modal scroll lock / layout stability:** keep background scrolling disabled while a modal is open, but avoid horizontal layout shift when the scrollbar disappears. Prefer `scrollbar-gutter: stable` on the actual scrolling root/container, with compatible scrollbar-width compensation if necessary. Preserve scroll position on close, allow content inside long dialogs to scroll, verify nested dialogs and responsive views. Check opening/closing on a desktop browser with classic scrollbars and on mobile without introducing extra horizontal overflow.
  Próba z dwoma oknami i przewijaniem wnętrza. Przy klasycznym pasku 15 px położenie karty 120,5 px i scrollY 100 px zachowane po otwarciu, próbie przewinięcia tła i zamknięciu. [Dowód](../../tests/owner-review.spec.ts)
- [x] **Scrollbar visual system:** style scrollbars consistently on all relevant scrollable surfaces (root, tables, sidebar, dropdowns, modal content) using shared tokens for thumb/track and compatible CSS. Keep them discoverable, usable, accessible in high-contrast settings, and respect platform overlay scrollbars; no forced thick scrollbar or horizontal overflow. Test both applications.
  Kolory we wspólnym CSS, przewijanie długiego kalendarza i systemowe kolory w forced-colors. [Dowód](../../tests/owner-review.spec.ts)

## Wybór dat na stronie gościa · 2026-12-26

**Confirmed · właściciel.** Ujednolicić pola daty i listy wyboru. W Day SPA trudno odczytać wynik i wybrać dzień.

**Proposed · wersja lokalna.** Wspólne pole daty dla wyszukiwania noclegów, zmiany rezerwacji i Day SPA. Całe pole otwiera kalendarz obok daty lub u dołu małego ekranu. Wynik Day SPA pokazuje osobno godziny, dostępność i stawki za osobę. [Pola daty](../../apps/web/src/components/DateField.astro) · [Day SPA](../../apps/web/src/pages/day-spa.astro)
