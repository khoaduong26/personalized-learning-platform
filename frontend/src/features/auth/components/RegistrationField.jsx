export default function RegistrationField({ label, name, error, ...props }) {
  return (
    <div className="registration-field">
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} required aria-invalid={!!error} aria-describedby={error ? `${name}-error` : undefined} {...props} />
      {error && <small id={`${name}-error`} className="registration-field-error">{error}</small>}
    </div>
  )
}
