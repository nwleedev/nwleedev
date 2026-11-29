import { X } from "lucide-react"
import type { Ref } from "react"
import { IconButton } from "./icon-button"

type PanelHeadingProps = {
  title: string
  titleId?: string
  close: () => void
  autoFocus?: boolean
  closeRef?: Ref<HTMLButtonElement>
}

export function PanelHeading({ title, titleId, close, autoFocus, closeRef }: PanelHeadingProps) {
  return <header className="editor-panel-heading">
    <h2 id={titleId}>{title}</h2>
    <IconButton ref={closeRef} aria-label={`${title} 닫기`} autoFocus={autoFocus} onPress={close}>
      <X aria-hidden="true" />
    </IconButton>
  </header>
}
