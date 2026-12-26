// Quarter turn between the four main pages, as if they were walls around the guest.
// Classic script in <head>: it must be ready before the first frame of the new page.
// Remove this file, src/styles/turn.css and their two lines in Site.astro to drop the effect.
(() => {
  const walls = ["/", "/noclegi/", "/kontakt/", "/day-spa/"];
  const wall = (url) => {
    const { origin, pathname } = new URL(url);
    return origin === location.origin ? walls.indexOf(pathname.replace(/\/?$/, "/")) : -1;
  };
  // 1 or -1 is the way round, 0 means no turn. Opposite walls also take one quarter turn.
  function way(from, to) {
    if (from < 0 || to < 0 || from === to) return 0;
    const step = (to - from + 4) % 4;
    return step === 2 ? Math.sign(to - from) : step === 1 ? 1 : -1;
  }
  // The no-referrer policy protects private booking links and also hides the previous URL here.
  // Pass only the number of the wall and remove it as soon as the next page starts.
  const note = "rive-wall";
  function leave(from) {
    try { if (from < 0) sessionStorage.removeItem(note); else sessionStorage.setItem(note, String(from)); } catch { /* no turn */ }
  }
  function previous() {
    try {
      const from = sessionStorage.getItem(note);
      sessionStorage.removeItem(note);
      return from === null ? -1 : Number(from);
    } catch { return -1; }
  }
  let clicked = "";
  addEventListener("click", (event) => { clicked = event.target.closest?.("a[href]")?.href ?? ""; }, true);
  addEventListener("submit", () => { clicked = ""; }, true);

  // Only a followed link or Back/Forward turns the page. Forms and reservations change at once.
  addEventListener("pageswap", (event) => {
    const back = event.activation?.navigationType === "traverse";
    const chosen = back || (clicked && way(wall(location.href), wall(clicked)));
    clicked = "";
    const from = event.viewTransition && chosen ? wall(location.href) : -1;
    leave(from);
    if (from < 0) event.viewTransition?.skipTransition();
  });
  addEventListener("pagereveal", (event) => {
    const turn = event.viewTransition;
    const step = way(previous(), wall(location.href));
    if (!turn || !step) {
      turn?.skipTransition();
      if (window.navigation?.activation?.navigationType === "push") document.documentElement.classList.add("arriving");
      return;
    }
    turn.types.add(step > 0 ? "right" : "left");
    // A guest who already acts on the new page does not wait for the turn to end.
    const finish = (event) => {
      turn.skipTransition();
      if (event.type !== "pointerdown") return;
      // The browser aims a press made during the turn at the root. Hand it to the control underneath.
      addEventListener("click", (click) => {
        if (click.target !== document.documentElement) return;
        document.elementFromPoint(click.clientX, click.clientY)?.closest("a, button")?.click();
      }, { once: true });
    };
    const events = ["pointerdown", "keydown", "wheel"];
    for (const name of events) addEventListener(name, finish, { once: true, passive: true });
    turn.finished.finally(() => { for (const name of events) removeEventListener(name, finish); });
  });
})();
