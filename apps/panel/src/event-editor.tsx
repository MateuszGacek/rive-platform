import { useId, useState } from 'react'
import { api, type EventPage } from '@rive/shared'
import { Alert, Badge, Button } from '@rive/shared/ui'
import { useAction, useResource } from './desk'
import { money, stamp } from './format'

function EventCard({ event, reload, loading }: { event: EventPage; reload: () => void; loading: boolean }) {
  const title = useId()
  const action = useAction()
  const [draft, setDraft] = useState<Pick<EventPage, 'version' | 'description'> | null>(null)
  const description = draft?.description ?? event.description
  const conflict = draft && draft.version !== event.version
  const locked = loading || action.locked
  const blocked = locked || !!conflict || action.code === 'VERSION'
  const changed = description.trim() !== event.description

  function save(published: boolean) {
    if (blocked) return
    const input = {
      id: event.id,
      description: published ? description.trim() : event.description,
      published,
      version: event.version,
    }
    action.run(
      (key) => api('publishEvent', input, key),
      published ? 'Opublikowano wydarzenie na stronie.' : 'Wycofano wydarzenie ze strony.',
      ({ events }) => {
        const latest = events.find((page) => page.id === event.id)
        setDraft(!published && changed && latest ? { version: latest.version, description } : null)
        reload()
      },
    )
  }
  return (
    <article className="panel-card flow" aria-labelledby={title}>
      <div className="between">
        <h3 id={title}>{event.name}</h3>
        <Badge tone={event.published ? 'success' : 'neutral'}>
          {event.published ? 'Na stronie' : 'Nieopublikowane'} · wersja {event.version}
        </Badge>
      </div>
      <p>
        {stamp(event.startsAt)} · {money(event.price)} za bilet
      </p>
      <label className="rv-field">
        Opis wydarzenia
        <textarea
          className="rv-input"
          rows={4}
          maxLength={450}
          value={description}
          disabled={locked}
          onChange={(e) => {
            setDraft({ version: draft?.version ?? event.version, description: e.target.value })
          }}
        />
      </label>
      <div>
        <small>Podgląd opisu · {description.length}/450</small>
        <p>{description.trim() || 'Uzupełnij opis przed publikacją.'}</p>
      </div>
      {conflict && (
        <Alert tone="warning">
          Nowsza treść · {event.description}
          <div className="controls">
            <Button size="sm" variant="secondary" onClick={() => setDraft(null)}>
              Przyjmij nowszą treść
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDraft({ version: event.version, description })}
            >
              Zachowaj mój szkic
            </Button>
          </div>
        </Alert>
      )}
      {action.feedback}
      {action.code === 'VERSION' && (
        <Button
          variant="secondary"
          disabled={locked}
          onClick={() => {
            action.clearError()
            reload()
          }}
        >
          Sprawdź najnowszą wersję
        </Button>
      )}
      <div className="controls">
        <Button
          disabled={blocked || !description.trim() || (event.published && !changed)}
          onClick={() => save(true)}
        >
          {event.published ? 'Opublikuj zmiany' : 'Opublikuj wydarzenie'}
        </Button>
        {event.published && (
          <Button variant="secondary" disabled={blocked} onClick={() => save(false)}>
            Wycofaj ze strony
          </Button>
        )}
      </div>
    </article>
  )
}

export function EventEditor() {
  const { data, status, load, busy } = useResource('eventPages')
  return (
    <section className="flow" aria-labelledby="future-events">
      <h2 id="future-events">Wydarzenia na stronie</h2>
      <p>
        Goście zobaczą tylko opublikowane wydarzenia do chwili ich rozpoczęcia. O bilety zapytają recepcję.
      </p>
      {status}
      {!status && !data?.events.length && <p>Brak nadchodzących wydarzeń.</p>}
      <div className="office-grid">
        {data?.events.map((event) => (
          <EventCard key={event.id} event={event} reload={load} loading={busy} />
        ))}
      </div>
    </section>
  )
}
