import { buttonClass } from './index.js'

const iso = (date: Date) => date.toISOString().slice(0, 10)
const parse = (day: string) => new Date(day + 'T12:00:00Z')
const polish = (date: Date, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString('pl-PL', { ...options, timeZone: 'UTC' })

function offset(day: string, days: number) {
  const date = parse(day)
  date.setUTCDate(date.getUTCDate() + days)
  return iso(date)
}

function openCalendar(input: HTMLInputElement, trigger: HTMLElement) {
  const selected = input.value.slice(0, 10)
  const min = input.min.slice(0, 10) || '0001-01-01'
  const max = input.max.slice(0, 10) || '9999-12-31'
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' })
  const label = input.getAttribute('aria-label') || input.labels?.[0]?.textContent?.trim() || 'Data'
  const dialog = document.createElement('dialog')
  dialog.className = 'rv-dialog rv-calendar'
  dialog.setAttribute('aria-label', 'Kalendarz · ' + label)
  dialog.innerHTML = `
    <div class="rv-dialog-head"><h2></h2><button type="button" aria-label="Zamknij kalendarz">×</button></div>
    <div class="rv-month">
      <button type="button" aria-label="Poprzedni miesiąc">‹</button>
      <strong aria-live="polite"></strong>
      <button type="button" aria-label="Następny miesiąc">›</button>
    </div>
    <div class="rv-days" aria-label="Dni miesiąca" role="group"></div>
    <p role="status"></p>
    <div class="rv-manual"><label>Data (RRRR-MM-DD)<input type="text" class="rv-input" autocomplete="off" maxlength="10"></label>
    <button type="button">Wybierz</button></div>`
  dialog.querySelector('h2')!.textContent = label
  const [close, previous, next, accept] = dialog.querySelectorAll('button')
  for (const button of [close, previous, next, accept]) button.className = buttonClass('tertiary', 'sm')
  const grid = dialog.querySelector<HTMLElement>('.rv-days')!
  const manual = dialog.querySelector('input')!
  const status = dialog.querySelector('p')!
  manual.value = selected
  const allowed = (day: string) => day >= min && day <= max
  function choose(day: string) {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(+parse(day)) ||
      iso(parse(day)) !== day ||
      !allowed(day)
    ) {
      status.textContent = 'Wpisz poprawną datę z dostępnego zakresu.'
      manual.setAttribute('aria-invalid', 'true')
      manual.focus()
      return
    }
    const value = input.type === 'datetime-local' ? day + (input.value.slice(10) || 'T00:00') : day
    dialog.close()
    // Bypass React's value tracker so native change and controlled fields receive the same edit.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    if (input.type === 'datetime-local') input.focus()
  }
  function draw(day: string, focus = false) {
    const current = parse(day)
    const start = day.slice(0, 7) + '-01'
    const month = parse(start)
    const end = new Date(month)
    end.setUTCMonth(end.getUTCMonth() + 1, 0)
    previous.disabled = start <= min
    next.disabled = iso(end) >= max
    dialog.querySelector('strong')!.textContent = polish(month, { month: 'long', year: 'numeric' })
    grid.replaceChildren()
    for (const weekday of ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd']) {
      const cell = document.createElement('span')
      cell.textContent = weekday
      grid.append(cell)
    }
    for (let i = 1; i <= end.getUTCDate(); i++) {
      const date = new Date(month)
      date.setUTCDate(i)
      const key = iso(date)
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = String(i)
      button.dataset.day = key
      button.setAttribute('aria-label', polish(date, { dateStyle: 'full' }))
      button.setAttribute('aria-pressed', String(key === selected))
      if (key === today) button.setAttribute('aria-current', 'date')
      button.disabled = !allowed(key)
      button.tabIndex = key === day ? 0 : -1
      if (i === 1) button.style.gridColumnStart = String(month.getUTCDay() || 7)
      button.onclick = () => choose(key)
      grid.append(button)
    }
    if (focus) grid.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
    function move(step: number) {
      const target = new Date(current)
      target.setUTCMonth(target.getUTCMonth() + step, 1)
      const last = new Date(target)
      last.setUTCMonth(last.getUTCMonth() + 1, 0)
      target.setUTCDate(Math.min(current.getUTCDate(), last.getUTCDate()))
      draw(iso(target) < min ? min : iso(target) > max ? max : iso(target), true)
    }
    previous.onclick = () => move(-1)
    next.onclick = () => move(1)
    grid.onkeydown = (event) => {
      const key = event.key
      const delta = (
        {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: -7,
          ArrowDown: 7,
          Home: -((current.getUTCDay() + 6) % 7),
          End: 6 - ((current.getUTCDay() + 6) % 7),
        } as Record<string, number>
      )[key]
      if (key === 'PageUp' || key === 'PageDown') {
        event.preventDefault()
        if (!(key === 'PageUp' ? previous : next).disabled) move(key === 'PageUp' ? -1 : 1)
      } else if (delta !== undefined) {
        event.preventDefault()
        const target = offset(day, delta)
        if (allowed(target)) draw(target, true)
      }
    }
  }
  close.onclick = () => dialog.close()
  accept.onclick = () => choose(manual.value.trim())
  manual.oninput = () => {
    status.textContent = ''
    manual.removeAttribute('aria-invalid')
  }
  manual.onkeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      accept.click()
    }
  }
  dialog.onclick = (event) => {
    if (event.target !== dialog) return
    const box = dialog.getBoundingClientRect()
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close()
  }
  const anchor = input.closest<HTMLElement>('.date-field')
  function position() {
    if (!anchor) return
    if (window.matchMedia('(max-width: 640px)').matches) {
      dialog.style.removeProperty('inset')
      return
    }
    const rect = anchor.getBoundingClientRect()
    const gap = 10
    const width = dialog.offsetWidth
    const height = dialog.offsetHeight
    const right = document.documentElement.clientWidth - width - gap
    const bottom = window.innerHeight - height - gap
    let left = rect.left
    let top = rect.bottom + gap
    if (top > bottom) {
      if (rect.top >= height + gap * 2) {
        top = rect.top - height - gap
      } else {
        left = rect.left >= width + gap * 2 ? rect.left - width - gap : rect.right + gap
        top = rect.top + (rect.height - height) / 2
      }
    }
    dialog.style.inset = Math.max(gap, Math.min(top, bottom)) + 'px auto auto ' +
      Math.max(gap, Math.min(left, right)) + 'px'
  }
  const observer = new ResizeObserver(position)
  dialog.onclose = () => {
    observer.disconnect()
    window.removeEventListener('resize', position)
    dialog.remove()
  }
  const initial = selected || today
  draw(initial < min ? min : initial > max ? max : initial)
  document.body.append(dialog)
  trigger.focus({ preventScroll: true })
  dialog.showModal()
  if (anchor) {
    position()
    observer.observe(dialog)
    window.addEventListener('resize', position)
  }
  grid.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
}

export function installCalendar() {
  document.addEventListener('click', (event) => {
    const target = event.target as Element
    const button = target.closest<HTMLElement>('.rv-date-trigger')
    const field = target.closest('.date-field') ?? target.closest('.rv-date')
    const input = field?.querySelector<HTMLInputElement>('input')
    if (!field || !input || input.disabled || input.readOnly) return
    const guestField = field.matches('.date-field')
    if (!guestField && !button && target !== input) return
    if (target === input && input.type === 'datetime-local') return
    event.preventDefault()
    // Return pointer users to the trigger so the browser does not select a native date segment.
    const trigger = guestField ? field.querySelector<HTMLElement>('.rv-date-trigger') : button
    openCalendar(input, trigger ?? input)
  })
  document.addEventListener('keydown', (event) => {
    const input = event.target
    if (
      !(input instanceof HTMLInputElement) ||
      !input.closest('.rv-date') ||
      input.disabled ||
      input.readOnly
    )
      return
    if (
      event.key === 'F4' ||
      (event.altKey && event.key === 'ArrowDown') ||
      (input.type === 'date' && (event.key === ' ' || (event.key === 'Enter' && input.closest('.date-field'))))
    ) {
      event.preventDefault()
      openCalendar(input, input)
    }
  })
}
