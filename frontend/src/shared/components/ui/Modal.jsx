import { useEffect, useRef } from 'react'

export default function Modal({ labelledBy, initialFocus, pending, onClose, children }) {
  const dialog = useRef(null)

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element.showModal()
    element.querySelector(initialFocus)?.focus()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [initialFocus])

  return (
    <dialog ref={dialog} className="ui-dialog" aria-labelledby={labelledBy}
      onCancel={event => {
        event.preventDefault()
        if (!pending) onClose()
      }}>
      {children}
    </dialog>
  )
}
