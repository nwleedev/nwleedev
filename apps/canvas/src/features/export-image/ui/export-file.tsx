import { Info } from "lucide-react"
import { Dialog, DialogTrigger } from "react-aria-components/Dialog"
import { Popover } from "react-aria-components/Popover"
import type { ReactNode, RefObject } from "react"

import type { Rect } from "@/entities/project"
import { maximumExportBytes, maximumExportDimension, maximumExportPixels } from "@/shared/export"
import { IconButton, observeSheetViewportRef, PanelHeading, Tooltip } from "@/shared/ui"

type ExportFileProps = {
  filename: string
  bounds?: Rect
  children: ReactNode
}

type ExportLimitListProps = Pick<ExportFileProps, "bounds">
type ExportLimitsProps = ExportLimitListProps & { anchor: RefObject<HTMLElement | null> }

const applicationExtension = ".nwlee."
const number = new Intl.NumberFormat("ko-KR")
const limitsGap = 11
const limitsViewportInset = 14

export function ExportFile({ filename, bounds, children }: ExportFileProps) {
  const extensionStart = filename.lastIndexOf(applicationExtension)

  return (
    <div className="image-export-file">
      <div className="image-export-filename" role="group" aria-label={filename} title={filename}>
        <span className="image-export-filename-stem" aria-hidden="true">{filename.slice(0, extensionStart)}</span>
        <span className="image-export-filename-extension" aria-hidden="true">{filename.slice(extensionStart)}</span>
      </div>
      {children}
      <div className="image-export-metadata">
        {bounds && <>
          <span className="image-export-detailed-metadata">{bounds.width} × {bounds.height} px</span>
          <span className="image-export-compact-metadata" aria-hidden="true">{bounds.width}×{bounds.height}px</span>
        </>}
      </div>
    </div>
  )
}

export function ExportLimits({ anchor, bounds }: ExportLimitsProps) {
  return (
    <DialogTrigger>
      <Tooltip label="한도 상세" placement="top">
        <IconButton className="image-export-limits" aria-label="한도 상세"><Info aria-hidden="true" /></IconButton>
      </Tooltip>
      <Popover ref={observeSheetViewportRef} className="image-export-limits-popover" data-viewport-popover triggerRef={anchor} placement="start bottom"
        offset={limitsGap} crossOffset={-limitsViewportInset} containerPadding={limitsViewportInset}>
        <Dialog className="image-export-limits-dialog" aria-label="한도 상세">
          <PanelHeading title="한도 상세" close="dialog" closeIcon="back"
            closeLabel="내보내기 설정으로 돌아가기" autoFocus />
          <ExportLimitList bounds={bounds} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

export function ExportLimitList({ bounds }: ExportLimitListProps) {
  const dimensionLimit = number.format(maximumExportDimension)
  const dimensions = bounds ? `${number.format(bounds.width)} × ${number.format(bounds.height)} px` : "없음"
  const pixels = bounds ? number.format(bounds.width * bounds.height) : "없음"
  const capacityLimit = number.format(maximumExportBytes / (1024 ** 2))

  return (
    <dl className="image-export-limit-list">
      <div>
        <dt>출력 치수</dt>
        <dd>{dimensions} / 각 {dimensionLimit} px</dd>
      </div>
      <div>
        <dt>총 픽셀 수</dt>
        <dd>{pixels} / {number.format(maximumExportPixels)}</dd>
      </div>
      <div>
        <dt>파일 용량</dt>
        <dd>최대 {capacityLimit} MiB</dd>
      </div>
    </dl>
  )
}
