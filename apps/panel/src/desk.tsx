import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { api, ApiError, type Inputs, type Outputs } from '@rive/shared'
import { Alert, Button, Checkbox, Field } from '@rive/shared/ui'
import type { Booking, Dashboard, Room, PoolId } from '@rive/shared/core'

export type Section =
  | 'today'
  | 'reservations'
  | 'rooms'
  | 'spa'
  | 'guests'
  | 'folios'
  | 'cleaning'
  | 'reports'
  | 'marketing'
  | 'team'
  | 'shifts'
  | 'sales'
  | 'channel'
  | 'inbox'
export type FirstNight = { day: string; pool: PoolId }
export type Overlay =
  | { kind: 'new'; spa?: boolean; firstNight?: FirstNight }
  | { kind: 'booking'; id: string; folio?: boolean }
  | { kind: 'room'; id: string }
  | { kind: 'ota'; booking?: Booking }
  | { kind: 'walk' | 'menu' | 'alerts' | 'manual' | 'account' | 'search' }

export const who = () => api('me', {})
export type Staff = Awaited<ReturnType<typeof who>>
export const roleName = {
  admin: 'Administrator',
  reception: 'Recepcja',
  marketing: 'Marketing',
  housekeeping: 'Sprzątanie',
}

export interface Desk {
  user: Staff
  today: string
  rooms: Room[]
  data?: Dashboard
  open: (overlay: Overlay | null) => void
  go: (section: Section) => void
  detail: (id: string, folio?: boolean) => void
  refresh: () => Promise<void>
  notice: (message: string) => void
  expired: () => void
}

export const DeskContext = createContext<Desk | null>(null)
export function useDesk() {
  const desk = useContext(DeskContext)
  if (!desk) throw new Error('Brak sesji pracownika.')
  return desk
}

export function useOperations() {
  const desk = useDesk()
  if (!desk.data) throw new Error('Brak dostępu do danych recepcji.')
  return { ...desk, data: desk.data }
}

export function problem(error: unknown) {
  return error instanceof Error ? error.message : 'Nie udało się wykonać operacji.'
}

type ListKey =
  | 'catalog'
  | 'eventPages'
  | 'services'
  | 'report'
  | 'staff'
  | 'shifts'
  | 'inbox'
  | 'audit'
  | 'privacyCases'
  | 'cms'
  | 'marketingSummary'
export function useResource<K extends ListKey>(name: K) {
  const { expired } = useDesk()
  const [data, setData] = useState<Outputs[K]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [params, change] = useState<Inputs[K]>({} as Inputs[K])
  const request = useRef(0)
  const load = useCallback(async () => {
    const id = ++request.current
    setBusy(true)
    setError('')
    try {
      const row = await api(name, params)
      if (id === request.current) setData(row)
    } catch (reason) {
      if (id !== request.current) return
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) expired()
      else setError(problem(reason))
    } finally {
      if (id === request.current) setBusy(false)
    }
  }, [expired, name, params])
  useEffect(() => {
    void load()
    return () => {
      request.current++
    }
  }, [load])
  const status = error ? (
    <Alert tone="error">
      {error}{' '}
      <Button size="sm" variant="secondary" onClick={() => void load()}>
        Ponów
      </Button>
    </Alert>
  ) : busy ? (
    <p role="status">Pobieram dane…</p>
  ) : null
  return { data, error, load, change, status, busy }
}

type Intent = { key: string; run: (id: string) => Promise<unknown>; done: (result: unknown) => void }

// A lost response must replay exactly the same payload and idempotency key.
export function useAction() {
  const { refresh, notice, expired } = useDesk()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [retry, setRetry] = useState<Intent | null>(null)
  const running = useRef(false)

  async function submit(intent: Intent) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError('')
    setCode('')
    try {
      const result = await intent.run(intent.key)
      setRetry(null)
      await refresh()
      intent.done(result)
    } catch (reason) {
      if (reason instanceof ApiError && [401, 403].includes(reason.status)) {
        expired()
        return
      }
      const uncertain =
        reason instanceof TypeError ||
        (reason instanceof ApiError && (!reason.status || reason.status >= 500))
      if (reason instanceof ApiError) setCode(reason.code)
      setRetry(uncertain ? intent : null)
      setError(
        uncertain
          ? 'Nie udało się potwierdzić zapisu. Sprawdź bieżący stan lub ponów tę samą operację.'
          : problem(reason),
      )
      if (uncertain) await refresh()
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  function run<T>(operation: (key: string) => Promise<T>, message: string, onSuccess?: (result: T) => void) {
    if (retry || running.current) return
    void submit({
      key: crypto.randomUUID(),
      run: operation,
      done: (result) => {
        notice(message)
        onSuccess?.(result as T)
      },
    })
  }

  const feedback = error && (
    <Alert tone="error">
      {error}
      {retry && (
        <Button size="sm" variant="secondary" loading={busy} onClick={() => void submit(retry)}>
          Ponów z tym samym identyfikatorem
        </Button>
      )}
    </Alert>
  )
  function clearError() {
    if (busy || retry) return
    setCode('')
    setError('')
  }
  return { run, busy, locked: busy || !!retry, code, clearError, feedback }
}

export type Action = ReturnType<typeof useAction>

export function SubmitForm({
  action,
  submit,
  children,
  label,
  destructive = false,
}: {
  action: Action
  submit: (data: FormData) => void
  children: ReactNode
  label: string
  destructive?: boolean
}) {
  const [validation, setValidation] = useState('')
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action.locked) return
    try {
      setValidation('')
      submit(new FormData(event.currentTarget))
    } catch (error) {
      setValidation(problem(error))
    }
  }
  return (
    <form
      className="flow"
      onSubmit={send}
      onChange={(event) => {
        setValidation('')
        if (event.target.name !== 'override') action.clearError()
      }}
    >
      <fieldset className="form-grid" disabled={action.locked}>
        {children}
      </fieldset>
      {validation && <Alert tone="error">{validation}</Alert>}
      {action.feedback}
      <div className="controls">
        <Button
          type="submit"
          variant={destructive ? 'destructive' : 'primary'}
          loading={action.busy}
          disabled={action.locked}
        >
          {label}
        </Button>
      </div>
    </form>
  )
}

export function Approval({ code }: { code: string }) {
  if (code !== 'CAPACITY') return null
  return (
    <div className="span">
      <Checkbox name="override" label="Potwierdzam wyjątek po sprawdzeniu sytuacji na miejscu" />
    </div>
  )
}

export function Price({
  label = 'Kwota (zł)',
  initial,
  name = 'amount',
}: {
  label?: string
  initial?: number
  name?: string
}) {
  return (
    <Field
      label={label}
      name={name}
      inputMode="decimal"
      required
      pattern="[0-9]+([.,][0-9]{1,2})?"
      defaultValue={initial === undefined ? undefined : (initial / 100).toFixed(2).replace('.', ',')}
    />
  )
}
