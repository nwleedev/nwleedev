import { X } from "lucide-react"
import type { Ref } from "react"
import { Button } from "react-aria-components/Button"

export function PanelHeading({ title, close, autoFocus, closeRef }: { title: string; close: () => void; autoFocus?: boolean; closeRef?: Ref<HTMLButtonElement> }) {
  return <header className="editor-panel-heading">
    <h2>{title}</h2>
    <Button ref={closeRef} type="button" aria-label={`${title} 닫기`} autoFocus={autoFocus} onPress={close}>
      <X aria-hidden="true" />
    </Button>
  </header>
}
