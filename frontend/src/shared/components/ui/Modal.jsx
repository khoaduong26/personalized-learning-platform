import { useEffect, useRef } from 'react'

export default function Modal({ labelledBy, initialFocus, returnFocusRef, pending, onClose, children }) {
  const dialog = useRef(null)

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    const fallback = returnFocusRef?.current
    element.showModal()
    element.querySelector(initialFocus)?.focus()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger !== document.body && trigger.isConnected) {
        trigger.focus()
        if (document.activeElement === trigger) return
      }
      if (fallback?.isConnected) fallback.focus()
    }
  }, [initialFocus, returnFocusRef])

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
