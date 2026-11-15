import { X } from "lucide-react"
import type { Ref } from "react"
import { IconButton } from "./icon-button"

type Props = {
  title: string
  close: () => void
  autoFocus?: boolean
  closeRef?: Ref<HTMLButtonElement>
}

export function PanelHeading({ title, close, autoFocus, closeRef }: Props) {
  return <header className="editor-panel-heading">
    <h2>{title}</h2>
    <IconButton ref={closeRef} aria-label={`${title} 닫기`} autoFocus={autoFocus} onPress={close}>
      <X aria-hidden="true" />
    </IconButton>
  </header>
}
