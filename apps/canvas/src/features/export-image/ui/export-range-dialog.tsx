import { RotateCcw } from "lucide-react"
import { useRef } from "react"
import { Button } from "react-aria-components/Button"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import type { Rect } from "@/entities/project"
import { sameRect } from "../model/export-selection-state"
import type { ExportFormat } from "../model/request"
import { ExportPreview } from "./export-preview"
import { PreviewSelection } from "./preview-selection"

import "./export-range-dialog.css"

type ExportRangeDialogProps = {
  open: boolean
  contentKey: string
  source: Rect
  region: Rect
  url?: string
  loading: boolean
  retry?: () => void
  format: ExportFormat
  onChange: (region: Rect) => void
  onCancel: () => void
  onApply: () => void
  onReset: () => void
}

export function ExportRangeDialog({ open, contentKey, source, region, url, loading, retry, format, onChange, onCancel, onApply, onReset }: ExportRangeDialogProps) {
  const hasCustomRange = !sameRect(region, source)
  const applyButton = useRef<HTMLButtonElement>(null)

  function resetRange() {
    applyButton.current?.focus({ preventScroll: true })
    onReset()
  }

  return (
    <ModalOverlay className="export-range-overlay" isOpen={open} onOpenChange={(isOpen) => {
      if (!isOpen) onCancel()
    }}>
      <Modal className="export-range-modal">
        <Dialog className="export-range-dialog">
          <header className="export-range-heading">
            <Heading slot="title">출력 범위 조절</Heading>
            {hasCustomRange && <Button type="button" className="export-range-reset" onPress={resetRange}>
              <RotateCcw aria-hidden="true" />
              범위 재설정
            </Button>}
            <div className="export-range-actions">
              <Button type="button" onPress={onCancel}>취소</Button>
              <Button ref={applyButton} type="button" onPress={onApply}>적용</Button>
            </div>
          </header>
          <ExportPreview url={url} loading={loading} retry={retry} format={format} aspectRatio={source.width / source.height}
            contentKey={contentKey} rangeEditor>
            <PreviewSelection source={source} region={region} onChange={onChange} />
          </ExportPreview>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
