import { RotateCcw } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Dialog } from "react-aria-components/Dialog"
import { Heading } from "react-aria-components/Heading"
import { Modal, ModalOverlay } from "react-aria-components/Modal"

import type { Rect } from "@/entities/project"
import { IconButton } from "@/shared/ui"

import { ExportPreview } from "./export-preview"
import { PreviewSelection } from "./preview-selection"

type ExportRangeDialogProps = {
  open: boolean
  contentKey: string
  source: Rect
  region: Rect
  url?: string
  loading: boolean
  onChange: (region: Rect) => void
  onCancel: () => void
  onApply: () => void
  onReset: () => void
}

function sameRect(left: Rect, right: Rect) {
  return left.x === right.x && left.y === right.y && left.width === right.width && left.height === right.height
}

export function ExportRangeDialog({ open, contentKey, source, region, url, loading, onChange, onCancel, onApply, onReset }: ExportRangeDialogProps) {
  const hasCustomRange = !sameRect(region, source)

  return (
    <ModalOverlay className="export-range-overlay" isOpen={open} onOpenChange={(isOpen) => {
      if (!isOpen) onCancel()
    }}>
      <Modal className="export-range-modal">
        <Dialog className="export-range-dialog" aria-label="내보내기 범위 편집">
          <header className="export-range-heading">
            <Heading slot="title">내보내기 범위 편집</Heading>
            {hasCustomRange && <IconButton className="export-range-reset" aria-label="범위 초기화" onPress={onReset}>
              <RotateCcw aria-hidden="true" />
            </IconButton>}
            <div className="export-range-actions">
              <Button type="button" onPress={onCancel}>취소</Button>
              <Button type="button" onPress={onApply}>적용</Button>
            </div>
          </header>
          <ExportPreview url={url} loading={loading} aspectRatio={source.width / source.height} contentKey={contentKey}>
            <PreviewSelection source={source} region={region} onChange={onChange} />
          </ExportPreview>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}
