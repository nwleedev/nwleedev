import { Check, X } from "lucide-react"
import type { ReactNode } from "react"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import { IconButton, observeSheetViewportRef } from "@/shared/ui"

import "./export-range-dialog.css"

type ExportRangeDialogProps = {
  open: boolean
  onCancel: () => void
  onApply: () => void
  children: ReactNode
}

export function ExportRangeDialog({ open, onCancel, onApply, children }: ExportRangeDialogProps) {
  return (
    <ModalOverlay ref={observeSheetViewportRef} className="export-range-overlay" isOpen={open} onOpenChange={(isOpen) => {
      if (!isOpen) onCancel()
    }}>
      <Modal className="export-range-modal">
        <Dialog className="export-range-dialog">
          <header className="export-range-heading">
            <Heading slot="title">출력 범위 조절</Heading>
            <div className="export-range-actions">
              <IconButton className="export-range-action" aria-label="취소" onPress={onCancel}>
                <X aria-hidden="true" />
              </IconButton>
              <IconButton className="export-range-action" aria-label="적용" onPress={onApply}>
                <Check aria-hidden="true" />
              </IconButton>
            </div>
          </header>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
