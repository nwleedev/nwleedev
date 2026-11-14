import { Button } from "react-aria-components/Button"

export function PanelHeading({ title, close }: { title: string; close: () => void }) {
  return <header className="editor-panel-heading">
    <h2>{title}</h2>
    <Button type="button" aria-label={`${title} 닫기`} onPress={close}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </Button>
  </header>
}
