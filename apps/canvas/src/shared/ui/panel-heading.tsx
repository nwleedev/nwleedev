import { ArrowLeft, X } from "lucide-react"
import type { ReactNode, Ref } from "react"
import { useAriaMobileSheetDismiss } from "./aria-mobile-sheet"
import { IconButton } from "./icon-button"
import "./panel-heading.css"

type PanelHeadingProps = {
  title: string
  titleId?: string
  close: (() => void) | "dialog"
  closeIcon?: "back"
  closeLabel?: string
  autoFocus?: boolean
  closeRef?: Ref<HTMLButtonElement>
  children?: ReactNode
}

export function PanelHeading({ title, titleId, close, closeIcon, closeLabel, autoFocus, closeRef, children }: PanelHeadingProps) {
  const closesDialog = close === "dialog"
  const dismissSheet = useAriaMobileSheetDismiss()
  const CloseIcon = closeIcon === "back" ? ArrowLeft : X

  return <header className="panel-heading">
    {children}
    <h2 id={titleId}>{title}</h2>
    <IconButton ref={closeRef} aria-label={closeLabel ?? `${title} 닫기`} autoFocus={autoFocus}
      slot={closesDialog && !dismissSheet ? "close" : undefined}
      onPress={closesDialog ? dismissSheet : close}>
      <CloseIcon aria-hidden="true" />
    </IconButton>
  </header>
}
