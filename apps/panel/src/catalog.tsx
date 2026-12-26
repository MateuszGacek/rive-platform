import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import {
  Alert,
  Badge,
  Brand,
  Button,
  Checkbox,
  Dialog,
  Field,
  LinkButton,
  Select,
  Tabs,
  Tooltip,
} from '@rive/shared/ui'
import '@rive/shared/style.css'
import { installCalendar } from '@rive/shared/calendar'
function Catalog() {
  const [open, toggle] = useState(false)
  const [view, setView] = useState('day')
  return (
    <article
      style={{ padding: '5vw', maxWidth: '64rem', margin: 'auto', display: 'grid', gap: 'var(--space-5)' }}
    >
      <Brand />
      <h1>Komponenty</h1>
      <p>Tab przenosi fokus. Spacja lub Enter uruchamia przycisk. Escape zamyka okno.</p>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <Button onClick={() => toggle(true)}>Otwórz okno</Button>
        <LinkButton variant="secondary" href="/">
          Wróć do panelu
        </LinkButton>
        <Button size="sm" variant="tertiary">
          Akcja dodatkowa
        </Button>
        <Button variant="destructive" size="lg">
          Usuń
        </Button>
        <Button loading />
        <Button disabled>Niedostępny</Button>
      </div>
      <Tabs
        value={view}
        onChange={setView}
        options={[
          { value: 'day', label: 'Dzień' },
          { value: 'week', label: 'Tydzień' },
        ]}
      />
      <Field label="Data" type="date" />
      <Field label="Gość" error="Uzupełnij pole." />
      <Select label="Rodzaj">
        <option>Studio</option>
        <option>Apartament</option>
      </Select>
      <Checkbox label="Przykład pola wyboru" />
      <Tooltip label="Wskazówka dostępna po ustawieniu fokusu">Pomoc</Tooltip>
      <Alert>Brak rezerwacji</Alert>
      <Alert tone="error">Nie udało się zapisać.</Alert>
      <Alert tone="warning">Sprawdź godzinę.</Alert>
      <div>
        <Badge tone="success">Potwierdzono</Badge>
      </div>
      <Dialog title="Wybór terminu" open={open} onClose={() => toggle(false)}>
        <Field type="date" label="Termin" />
        <Button onClick={() => toggle(false)}>Gotowe</Button>
      </Dialog>
    </article>
  )
}
installCalendar()
createRoot(document.getElementById('catalog')!).render(<Catalog />)
