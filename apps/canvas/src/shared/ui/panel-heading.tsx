import { X } from "lucide-react"
import type { ReactNode, Ref } from "react"
import { IconButton } from "./icon-button"
import "./panel-heading.css"

type PanelHeadingProps = {
  title: string
  titleId?: string
  close: (() => void) | "dialog"
  closeLabel?: string
  autoFocus?: boolean
  closeRef?: Ref<HTMLButtonElement>
  children?: ReactNode
}

export function PanelHeading({ title, titleId, close, closeLabel, autoFocus, closeRef, children }: PanelHeadingProps) {
  const closesDialog = close === "dialog"

  return <header className="panel-heading">
    {children}
    <h2 id={titleId}>{title}</h2>
    <IconButton ref={closeRef} aria-label={closeLabel ?? `${title} 닫기`} autoFocus={autoFocus}
      slot={closesDialog ? "close" : undefined} onPress={closesDialog ? undefined : close}>
      <X aria-hidden="true" />
    </IconButton>
  </header>
}
