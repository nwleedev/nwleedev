import { useRef, useState, type ReactNode } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"
import { SheetHandle } from "@/shared/ui"

import "./export-bottom-sheet.css"

type ExportBottomSheetProps = {
  children: ReactNode
  close: () => void
  labelledBy: string
}

export function ExportBottomSheet({ children, close, labelledBy }: ExportBottomSheetProps) {
  const sheet = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)

  return <ModalOverlay className="export-bottom-sheet-overlay" isOpen onOpenChange={(isOpen) => {
    if (!isOpen) close()
  }}>
    <Modal ref={sheet} className="export-bottom-sheet-modal" data-expanded={expanded}>
      <Dialog className="export-bottom-sheet-dialog" aria-labelledby={labelledBy}>
        <SheetHandle sheet={sheet} expanded={expanded} onExpandedChange={setExpanded}
          expandLabel="내보내기 시트 전체 화면으로 펼치기" collapseLabel="내보내기 시트 접기" />
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
}
