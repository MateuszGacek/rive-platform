import { useEffect, useId, useRef, type ReactNode, type ComponentProps } from 'react'
import { buttonClass, type Variant, type Size } from './index.js'
type Control = { label: string; error?: string }
type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'error'
type ButtonProps = { variant?: Variant; size?: Size; loading?: boolean }
export function Button({
  variant,
  size,
  loading,
  disabled,
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps & ComponentProps<'button'>) {
  return (
    <button
      {...props}
      type={type}
      className={buttonClass(variant, size) + ' ' + className}
      disabled={loading || disabled}
      aria-busy={loading}
    >
      {loading ? 'Proszę czekać…' : children}
    </button>
  )
}
export function LinkButton({
  variant,
  size,
  className = '',
  ...props
}: Omit<ButtonProps, 'loading'> & ComponentProps<'a'>) {
  return <a {...props} className={buttonClass(variant, size) + ' ' + className} />
}
function useField(id?: string, error?: string) {
  const uid = useId()
  const controlId = id ?? uid
  return {
    id: controlId,
    'aria-invalid': !!error,
    'aria-describedby': error ? controlId + '-error' : undefined,
  }
}
function Label({ id, label, error, children }: { id: string; children: ReactNode } & Control) {
  return (
    <div className="rv-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <span role="alert" id={id + '-error'}>
          {error}
        </span>
      )}
    </div>
  )
}
export function Field({ label, error, className = '', ...props }: Control & ComponentProps<'input'>) {
  const attrs = useField(props.id, error)
  return (
    <Label id={attrs.id} label={label} error={error}>
      {props.type === 'date' || props.type === 'datetime-local' ? (
        <span className="rv-date">
          <input {...props} {...attrs} className={'rv-input ' + className} />
          <button
            type="button"
            className="rv-date-trigger"
            aria-haspopup="dialog"
            aria-label={'Kalendarz · ' + label}
            disabled={props.disabled || props.readOnly}
          />
        </span>
      ) : (
        <input {...props} {...attrs} className={'rv-input ' + className} />
      )}
    </Label>
  )
}
export function Select({ label, error, className = '', ...props }: Control & ComponentProps<'select'>) {
  const attrs = useField(props.id, error)
  return (
    <Label id={attrs.id} label={label} error={error}>
      <select {...props} {...attrs} className={'rv-input ' + className} />
    </Label>
  )
}
export function Checkbox({ label, error, ...props }: Control & ComponentProps<'input'>) {
  const attrs = useField(props.id, error)
  return (
    <label className="rv-check">
      <input {...props} {...attrs} type="checkbox" />
      {label}
      {error && (
        <span role="alert" id={attrs.id + '-error'}>
          {error}
        </span>
      )}
    </label>
  )
}
export function Alert({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className="rv-alert" data-tone={tone}>
      {children}
    </div>
  )
}
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="rv-badge" data-tone={tone}>
      {children}
    </span>
  )
}
export function Brand({ className = '' }: { className?: string }) {
  return <span className={'rv-brand ' + className}>rivé</span>
}
export function Dialog({
  title,
  children,
  open,
  onClose,
}: {
  title: string
  children: ReactNode
  open: boolean
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    if (open) dialog.showModal()
    else dialog.close()
    return () => dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="rv-dialog"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="rv-dialog-head">
        <h2 id={id}>{title}</h2>
        <Button variant="tertiary" aria-label="Zamknij" onClick={onClose}>
          ×
        </Button>
      </div>
      {open && children}
    </dialog>
  )
}
export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (s: T) => void
}) {
  return (
    <div className="rv-tabs" role="group" aria-label="Wybór widoku">
      {options.map((option) => (
        <Button
          key={option.value}
          size="sm"
          variant={value === option.value ? 'primary' : 'secondary'}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return (
    <span
      className="rv-tooltip"
      tabIndex={0}
      aria-describedby={id}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.dataset.hide = 'yes'
      }}
      onFocus={(e) => delete e.currentTarget.dataset.hide}
      onMouseEnter={(e) => delete e.currentTarget.dataset.hide}
    >
      {children}
      <span role="tooltip" id={id}>
        {label}
      </span>
    </span>
  )
}
