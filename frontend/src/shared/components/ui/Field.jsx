export default function Field({ label, name, id = name, error, hint, action, children, 'aria-describedby': description, ...props }) {
  const describedBy = [description, hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  const control = {
    ...props,
    className: ['ui-control', props.className].filter(Boolean).join(' '),
    id,
    name,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  }

  const input = children ? <select {...control}>{children}</select> : <input {...control} />

  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      {action ? <div className="ui-field-with-action">{input}{action}</div> : input}
      {hint && <span className="ui-field-hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="ui-field-error" id={`${id}-error`}>{error}</span>}
    </div>
  )
}
