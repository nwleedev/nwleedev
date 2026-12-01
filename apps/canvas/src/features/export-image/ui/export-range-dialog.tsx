import { RotateCcw } from "lucide-react"
import { useRef, type ReactNode } from "react"
import { Button } from "react-aria-components/Button"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import { observeSheetViewport } from "@/shared/ui"

import "./export-range-dialog.css"

type ExportRangeDialogProps = {
  open: boolean
  hasCustomRange: boolean
  onCancel: () => void
  onApply: () => void
  onReset: () => void
  children: ReactNode
}

export function ExportRangeDialog({ open, hasCustomRange, onCancel, onApply, onReset, children }: ExportRangeDialogProps) {
  const applyButton = useRef<HTMLButtonElement>(null)

  function resetRange() {
    applyButton.current?.focus()
    onReset()
  }

  return (
    <ModalOverlay ref={observeSheetViewport} className="export-range-overlay" isOpen={open} onOpenChange={(isOpen) => {
      if (!isOpen) onCancel()
    }}>
      <Modal className="export-range-modal">
        <Dialog className="export-range-dialog">
          <header className="export-range-heading">
            <Heading slot="title">출력 범위 조절</Heading>
            <Button type="button" className="export-range-reset" data-custom-range={hasCustomRange || undefined} onPress={resetRange}>
              <RotateCcw aria-hidden="true" />
              범위 재설정
            </Button>
            <div className="export-range-actions">
              <Button type="button" onPress={onCancel}>취소</Button>
              <Button ref={applyButton} type="button" onPress={onApply}>적용</Button>
            </div>
          </header>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
