import type { Ref } from "react"
import { Button } from "react-aria-components/Button"

export function PanelHeading({ title, close, autoFocus, closeRef }: { title: string; close: () => void; autoFocus?: boolean; closeRef?: Ref<HTMLButtonElement> }) {
  return <header className="editor-panel-heading">
    <h2>{title}</h2>
    <Button ref={closeRef} type="button" aria-label={`${title} 닫기`} autoFocus={autoFocus} onPress={close}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </Button>
  </header>
}
