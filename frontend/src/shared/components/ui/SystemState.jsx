import { useId } from 'react'
import Icon from './Icon'
import './system-state.css'

const icons = { 'signed-out': 'lock', forbidden: 'shield', empty: 'book', error: 'warning', 'not-found': 'search' }

export default function SystemState({ variant, title, description, actions, children, page = false, mark }) {
  const headingId = useId()
  const Heading = page ? 'h1' : 'h2'
  const loading = variant === 'loading'
  const role = loading || variant === 'empty' ? 'status' : variant === 'error' ? 'alert' : undefined

  return (
    <section className="system-state" data-variant={variant} aria-labelledby={headingId}>
      {mark ?? <div className="system-state-mark" aria-hidden="true">
        {loading ? <span className="system-state-spinner" /> : <Icon name={icons[variant]} />}
      </div>}
      <div className="system-state-copy" role={role}>
        <Heading id={headingId}>{title}</Heading>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="system-state-actions">{actions}</div>}
      {children}
    </section>
  )
}
