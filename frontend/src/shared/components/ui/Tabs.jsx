export default function Tabs({ label, items, value, onChange, idPrefix, className = 'ui-tabs' }) {
  function moveFocus(event) {
    if (!items.length) return
    const index = items.findIndex(item => item.id === value)
    const last = items.length - 1
    let next

    switch (event.key) {
      case 'ArrowLeft': next = index <= 0 ? last : index - 1; break
      case 'ArrowRight': next = index === last ? 0 : index + 1; break
      case 'Home': next = 0; break
      case 'End': next = last; break
      default: return
    }

    event.preventDefault()
    event.currentTarget.querySelectorAll('[role="tab"]')[next]?.focus()
    onChange(items[next].id)
  }

  return (
    <div className={className} role="tablist" aria-label={label} onKeyDown={moveFocus}>
      {items.map(({ id, label: tabLabel }) => (
        <button key={id} type="button" role="tab" id={`${idPrefix}-tab-${id}`}
          aria-controls={`${idPrefix}-panel-${id}`} aria-selected={value === id}
          tabIndex={value === id ? 0 : -1} onClick={() => onChange(id)}>
          {tabLabel}
        </button>
      ))}
    </div>
  )
}
