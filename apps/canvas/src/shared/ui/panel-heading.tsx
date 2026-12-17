import { ArrowLeft, X } from "lucide-react"
import type { ReactNode, Ref } from "react"
import { useMobileSheetDismiss } from "./mobile-sheet"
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
  const dismissSheet = useMobileSheetDismiss()
  const CloseIcon = closeIcon === "back" ? ArrowLeft : X
  const resolvedCloseLabel = closeLabel ?? `${title} 닫기`
  const closeSlot = (closesDialog && !dismissSheet) ? "close" : undefined

  return <header className="panel-heading">
    {children}
    <h2 id={titleId}>{title}</h2>
    <IconButton ref={closeRef} aria-label={resolvedCloseLabel} autoFocus={autoFocus}
      slot={closeSlot}
      onPress={closesDialog ? dismissSheet : close}>
      <CloseIcon aria-hidden="true" />
    </IconButton>
  </header>
}
