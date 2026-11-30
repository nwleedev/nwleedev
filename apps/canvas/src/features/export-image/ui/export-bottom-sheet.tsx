import { useCallback, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { observeSheetViewport, SheetHandle } from "@/shared/ui"

import { usePanelDismissal } from "./use-panel-dismissal"
import "./export-bottom-sheet.css"

type ExportBottomSheetProps = {
  children: ReactNode
  close: () => void
  labelledBy: string
  onDetailEscape?: () => void
}

export function ExportBottomSheet({ children, close, labelledBy, onDetailEscape }: ExportBottomSheetProps) {
  const { open, overlayRef, onOpenChange } = usePanelDismissal(close)
  const sheet = useRef<HTMLDivElement>(null)
  const bindSheet = useCallback((element: HTMLDivElement | null) => {
    sheet.current = element
    const stop = observeSheetViewport(element)
    return () => {
      stop?.()
      sheet.current = null
    }
  }, [])
  const [expanded, setExpanded] = useState(false)

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || event.nativeEvent.isComposing || !onDetailEscape) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    onDetailEscape()
  }

  return <ModalOverlay ref={overlayRef} className="export-bottom-sheet-overlay" isOpen={open}
    isKeyboardDismissDisabled={Boolean(onDetailEscape)} onOpenChange={onOpenChange}>
    <Modal ref={bindSheet} className="export-bottom-sheet-modal draggable-sheet" data-expanded={expanded} data-viewport-sheet="">
      <Dialog className="export-bottom-sheet-dialog" aria-labelledby={labelledBy}
        render={(props) => <section {...props} onKeyDownCapture={handleKeyDown} />}>
        <SheetHandle sheet={sheet} expanded={expanded} onExpandedChange={setExpanded}
          expandLabel="내보내기 시트 전체 화면으로 펼치기" collapseLabel="내보내기 시트 접기" />
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
}
