import { CircleAlert } from "lucide-react"
import { useLayoutEffect, useRef } from "react"

import "./field-error.css"

type FieldErrorProps = { id: string; message: string; visible: boolean }

export function FieldError({ id, message, visible }: FieldErrorProps) {
  const alert = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    if (!visible || !alert.current) return
    const field = alert.current.ownerDocument.activeElement
    const descriptions = field?.getAttribute("aria-describedby")?.split(" ")
    if (descriptions?.includes(id)) alert.current.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [id, visible])

  return (
    <p ref={alert} id={id} className="editor-field-error" data-message={message} role="alert">
      {visible && <><CircleAlert aria-hidden="true" /><span>{message}</span></>}
    </p>
  )
}
