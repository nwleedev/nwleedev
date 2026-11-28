import { RotateCcw } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Radio } from "react-aria-components/RadioGroup"
import { useId, useMemo, useState } from "react"

import { readMemoBodies, type ProjectDocument, type Rect } from "@/entities/project"

import { IconButton, PanelHeading, PercentSlider, RadioChoices } from "@/shared/ui"
import { fitsOutput, maximumExportBytes } from "@/shared/export"
import { exportImages, requestBounds, type ExportFormat, type ExportRequest } from "../model/request"
import { downloadBlob, downloadName } from "@/shared/download"

import { hasClippedMemo } from "../model/memo-layout"
import { selectionInBounds } from "../model/resize-selection"
import { exportContentKey, selectionForContent, updateExportSelection, type ExportSelectionState } from "../model/export-selection-state"
import { exportRequestFormat } from "../model/export-quality"
import { usePreview } from "../model/use-preview"
import { ExportBottomSheet } from "./export-bottom-sheet"
import { ExportOffcanvas } from "./export-offcanvas"
import { ExportPreview } from "./export-preview"
import { ExportRangeDialog } from "./export-range-dialog"

type Props = {
  document: ProjectDocument
  close: () => void
  desktop?: boolean
}
const formats = { png: "PNG", svg: "SVG", jpg: "JPG" } satisfies Record<ExportFormat, string>
const maximumQuality = 100
const exportMargin = 32
const mib = 1024 ** 2
const byteCount = new Intl.NumberFormat("ko-KR")

function sameRect(left: Rect, right: Rect) {
  return left.x === right.x && left.y === right.y && left.width === right.width && left.height === right.height
}

export function ImageExport({ document, close, desktop = false }: Props) {
  const titleId = useId()
  const [format, setFormat] = useState<ExportFormat>("png")
  const [quality, setQuality] = useState(maximumQuality)
  const [selection, setSelection] = useState<ExportSelectionState>()
  const [rangeOpen, setRangeOpen] = useState(false)
  const memoBodies = useMemo(() => readMemoBodies(document.memoUpdates), [document.memoUpdates])
  const contentKey = useMemo(() => exportContentKey(document, memoBodies), [document, memoBodies])
  const currentSelection = selectionForContent(selection, contentKey)
  if (selection && currentSelection !== selection) setSelection(currentSelection)
  const images = useMemo(() => exportImages(document), [document])
  const sourceBounds = useMemo(() => requestBounds(images, exportMargin), [images])
  const selectedBounds = useMemo(() => sourceBounds && selectionInBounds(currentSelection.applied, sourceBounds), [currentSelection.applied, sourceBounds])
  const bounds = desktop ? selectedBounds : sourceBounds
  const selectionRegion = desktop && sourceBounds && selectionInBounds(currentSelection.draft ?? currentSelection.applied, sourceBounds)

  function updateSelection(action: Parameters<typeof updateExportSelection>[2]) {
    setSelection((previous) => updateExportSelection(previous, contentKey, action))
  }

  function openRangeEditor() {
    updateSelection({ type: "open" })
    setRangeOpen(true)
  }

  function cancelRangeEditor() {
    updateSelection({ type: "cancel" })
    setRangeOpen(false)
  }

  function applyRangeEditor() {
    if (sourceBounds) updateSelection({ type: "apply", bounds: sourceBounds })
    setRangeOpen(false)
  }

  function resetRangeEditor() {
    if (sourceBounds) updateSelection({ type: "change", region: sourceBounds })
  }

  const settings = useMemo(() => {
    const theme = getComputedStyle(window.document.documentElement)
    return {
      ...exportRequestFormat(format, quality), images,
      ink: theme.getPropertyValue("--text").trim(),
      paper: theme.getPropertyValue("--surface").trim(),
    }
  }, [format, images, quality])
  const request = useMemo<ExportRequest | undefined>(() => {
    if (bounds && fitsOutput(bounds)) return { ...settings, bounds }
  }, [bounds, settings])
  const clippedMemo = useMemo(() => bounds && fitsOutput(bounds) && hasClippedMemo(images, bounds), [images, bounds])
  const { current, imageUrl: outputUrl } = usePreview(request)
  const result = current && "result" in current ? current.result : undefined
  const output = result?.blob
  const filename = downloadName(document.project.title, format)
  const tooLarge = output && output.size > maximumExportBytes
  const needsSource = desktop
    ? rangeOpen || !request
    : !request || !!tooLarge || !!(current && "failed" in current)
  const sourceRequest = useMemo<ExportRequest | undefined>(() => {
    if (sourceBounds && needsSource) return { ...settings, bounds: sourceBounds, previewOnly: true }
  }, [needsSource, settings, sourceBounds])
  const { current: source, imageUrl: sourceUrl } = usePreview(sourceRequest)
  function content(onClose: () => void) {
    return <>
    <section id={desktop ? "image-export-content" : undefined} className="image-export" aria-label="이미지 내보내기 설정">
      <div className="image-export-content">
        <PanelHeading title="이미지 내보내기" titleId={titleId} close={onClose} autoFocus />
        <div className="image-export-settings">
          {sourceBounds && bounds && desktop && (
            <div className="image-export-preview-group">
              <div className="image-export-preview-heading">
                <h3>미리보기</h3>
                {!sameRect(bounds, sourceBounds) && <IconButton className="image-export-range-reset"
                  aria-label="범위 초기화" onPress={() => updateSelection({ type: "reset" })}>
                  <RotateCcw aria-hidden="true" />
                </IconButton>}
              </div>
              <ExportPreview url={outputUrl ?? sourceUrl} loading={!current && !source && !outputUrl && !sourceUrl}
                aspectRatio={outputUrl ? bounds.width / bounds.height : sourceBounds.width / sourceBounds.height}
                contentKey={contentKey} onOpenRange={openRangeEditor} />
            </div>
          )}
          <RadioChoices label="파일 형식" value={format} onChange={(value) => {
            const next = (Object.keys(formats) as ExportFormat[]).find((key) => key === value)
            if (next) setFormat(next)
          }}>
            {Object.entries(formats).map(([key, label]) => <Radio key={key} value={key}>{label}</Radio>)}
          </RadioChoices>
          {format === "jpg" && <p className="image-export-jpg-note">JPG는 흰색 배경으로 저장되며 손실 압축을 적용합니다.</p>}
          <PercentSlider label="전체 JPG 품질" minValue={0} value={format === "jpg" ? quality : maximumQuality}
            isDisabled={format !== "jpg"} onChange={setQuality} />
          <div className="image-export-notices">
            {!bounds && <p>내보낼 이미지를 추가해 주세요.</p>}
            {bounds && !request && <p role="alert">{desktop
              ? "출력 크기 한도를 넘었습니다. 내보내기 범위나 배치를 조정해 주세요."
              : "출력 크기 한도를 넘었습니다. 시트를 닫고 캔버스 배치를 조정해 주세요."}</p>}
            {((current && "failed" in current) || (source && "failed" in source)) && <p role="alert">이미지를 내보낼 수 없습니다.</p>}
            {clippedMemo && <p role="alert">표시 영역을 넘는 메모는 일부 잘립니다.</p>}
            {tooLarge && <p role="alert">{desktop
              ? "64 MiB를 초과했습니다. 영역이나 형식을 조정해 주세요."
              : "파일 크기가 64 MiB를 초과했습니다. 형식을 바꾸거나, 시트를 닫고 캔버스 배치를 조정해 주세요."}</p>}
          </div>
          {sourceBounds && bounds && !desktop && (
            <ExportPreview url={outputUrl ?? sourceUrl} loading={!outputUrl && !sourceUrl && !source}
              aspectRatio={sourceBounds.width / sourceBounds.height} contentKey={contentKey} />
          )}
        </div>
        <footer className="image-export-footer">
          <div className="image-export-file">
            <p className="image-export-filename">{filename}</p>
            <div className="image-export-metadata">
              {bounds && <span>{bounds.width} × {bounds.height}px</span>}
              {request && !current && <span role="status">용량 계산 중</span>}
              {output && <span>예상 용량 {byteCount.format(output.size)}바이트{output.size >= mib && (
                <span className="image-export-mib"> ({(output.size / mib).toFixed(2)} MiB)</span>
              )}</span>}
            </div>
          </div>
          <Button className="image-export-save" type="button" isDisabled={!output || !!tooLarge} onPress={() => {
            if (output && !tooLarge) downloadBlob(output, filename)
          }}>이미지 저장</Button>
        </footer>
      </div>
    </section>
    {desktop && sourceBounds && selectionRegion && <ExportRangeDialog open={rangeOpen} contentKey={contentKey}
      source={sourceBounds} region={selectionRegion} url={sourceUrl} loading={!source && !sourceUrl}
      onChange={(region) => updateSelection({ type: "change", region })} onCancel={cancelRangeEditor}
      onApply={applyRangeEditor} onReset={resetRangeEditor} />}
    </>
  }

  return desktop
    ? <ExportOffcanvas close={close}>{(requestClose) => content(requestClose)}</ExportOffcanvas>
    : <ExportBottomSheet close={close} labelledBy={titleId}>{content(close)}</ExportBottomSheet>
}
