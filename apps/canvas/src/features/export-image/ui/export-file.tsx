import { Info, LoaderCircle } from "lucide-react"
import { Dialog, DialogTrigger } from "react-aria-components/Dialog"
import { Popover } from "react-aria-components/Popover"
import type { Ref } from "react"

import type { Rect } from "@/entities/project"
import { maximumExportBytes, maximumExportDimension, maximumExportPixels } from "@/shared/export"
import { IconButton, PanelHeading } from "@/shared/ui"

type ExportFileProps = {
  filename: string
  bounds?: Rect
  bytes?: number
  calculating: boolean
  openLimits?: () => void
  limitsTrigger?: Ref<HTMLButtonElement>
}

type ExportLimitsProps = Pick<ExportFileProps, "bounds" | "bytes" | "calculating">

const applicationExtension = ".nwlee."
const number = new Intl.NumberFormat("ko-KR")

export function ExportFile({ filename, bounds, bytes, calculating, openLimits, limitsTrigger }: ExportFileProps) {
  const extensionStart = filename.lastIndexOf(applicationExtension)

  return (
    <div className="image-export-file">
      <div className="image-export-filename" role="group" aria-label={filename} title={filename}>
        <span className="image-export-filename-stem" aria-hidden="true">{filename.slice(0, extensionStart)}</span>
        <span className="image-export-filename-extension" aria-hidden="true">{filename.slice(extensionStart)}</span>
      </div>
      {openLimits ? (
        <IconButton ref={limitsTrigger} className="image-export-limits" aria-label="한도 상세"
          onPress={openLimits}><Info aria-hidden="true" /></IconButton>
      ) : <ExportLimits bounds={bounds} bytes={bytes} calculating={calculating} />}
      <div className="image-export-metadata">
        {bounds && <>
          <span className="image-export-detailed-metadata">{bounds.width} × {bounds.height} px</span>
          <span className="image-export-compact-metadata" aria-hidden="true">{bounds.width}×{bounds.height}px</span>
        </>}
        {bounds && (calculating || bytes !== undefined) && <span aria-hidden="true">/</span>}
        {calculating && <span className="image-export-calculating" role="status">
          <LoaderCircle className="status-progress" aria-hidden="true" />계산 중
        </span>}
        {bytes !== undefined && <>
          <span className="image-export-detailed-metadata">예상 용량 {number.format(bytes)}바이트</span>
          <span className="image-export-compact-metadata" aria-hidden="true">{bytes} B</span>
        </>}
      </div>
    </div>
  )
}

function ExportLimits({ bounds, bytes, calculating }: ExportLimitsProps) {
  return (
    <DialogTrigger>
      <IconButton className="image-export-limits" aria-label="한도 상세"><Info aria-hidden="true" /></IconButton>
      <Popover className="image-export-limits-popover" placement="top end">
        <Dialog className="image-export-limits-dialog" aria-label="한도 상세">
          <PanelHeading title="한도 상세" close="dialog" autoFocus />
          <ExportLimitList bounds={bounds} bytes={bytes} calculating={calculating} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

export function ExportLimitList({ bounds, bytes, calculating }: ExportLimitsProps) {
  const dimensionLimit = number.format(maximumExportDimension)
  const dimensions = bounds ? `${number.format(bounds.width)} × ${number.format(bounds.height)} px` : "없음"
  const pixels = bounds ? number.format(bounds.width * bounds.height) : "없음"
  const capacity = bytes === undefined ? (calculating ? "계산 중" : "없음") : `${number.format(bytes)} 바이트`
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
        <dd>{capacity} / {capacityLimit} MiB</dd>
      </div>
    </dl>
  )
}
