import { X } from "lucide-react"
import type { Ref } from "react"
import { IconButton } from "./icon-button"

type PanelHeadingProps = {
  title: string
  titleId?: string
  close: (() => void) | "dialog"
  autoFocus?: boolean
  closeRef?: Ref<HTMLButtonElement>
}

export function PanelHeading({ title, titleId, close, autoFocus, closeRef }: PanelHeadingProps) {
  const closesDialog = close === "dialog"

  return <header className="editor-panel-heading">
    <h2 id={titleId}>{title}</h2>
    <IconButton ref={closeRef} aria-label={`${title} 닫기`} autoFocus={autoFocus}
      slot={closesDialog ? "close" : undefined} onPress={closesDialog ? undefined : close}>
      <X aria-hidden="true" />
    </IconButton>
  </header>
}
