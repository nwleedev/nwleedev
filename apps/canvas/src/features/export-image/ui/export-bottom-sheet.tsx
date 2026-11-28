import type { ReactNode } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import "./export-bottom-sheet.css"

type ExportBottomSheetProps = {
  children: ReactNode
  close: () => void
  labelledBy: string
}

export function ExportBottomSheet({ children, close, labelledBy }: ExportBottomSheetProps) {
  return <ModalOverlay className="export-bottom-sheet-overlay" isOpen onOpenChange={(isOpen) => {
    if (!isOpen) close()
  }}>
    <Modal className="export-bottom-sheet-modal">
      <Dialog className="export-bottom-sheet-dialog" aria-labelledby={labelledBy}>
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
}
