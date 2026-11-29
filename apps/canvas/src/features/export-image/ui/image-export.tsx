import { RotateCcw } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Radio } from "react-aria-components/RadioGroup"
import { useId, useMemo, useState, type ReactNode } from "react"

import { readMemoBodies, type ProjectDocument } from "@/entities/project"

import { IconButton, PanelHeading, PercentSlider, RadioChoices } from "@/shared/ui"
import { fitsOutput, maximumExportBytes } from "@/shared/export"
import { exportImages, requestBounds, type ExportFormat, type ExportRequest } from "../model/request"
import { downloadBlob, downloadName } from "@/shared/download"

import { hasClippedMemo } from "../model/memo-layout"
import { selectionInBounds } from "../model/resize-selection"
import {
  defaultPreviewZoom, exportContentKey, sameRect, selectionForContent, updateExportSelection,
  type ExportSelectionAction, type ExportSelectionState,
} from "../model/export-selection-state"
import { exportRequestFormat } from "../model/export-quality"
import { usePreview } from "../model/use-preview"
import { ExportBottomSheet } from "./export-bottom-sheet"
import { ExportOffcanvas } from "./export-offcanvas"
import { ExportPreview } from "./export-preview"
import { ExportRangeDialog } from "./export-range-dialog"

type ImageExportProps = {
  document: ProjectDocument
  close: () => void
  desktop: boolean
  active: boolean
}

type ExportView = ExportSelectionState & { previewZoom: number }
type ExportViewAction = ExportSelectionAction | { type: "zoom"; value: number }
type ImageExportDialogProps = Omit<ImageExportProps, "active"> & {
  memoBodies: ReadonlyMap<string, string>
  view: ExportView
  updateView: (action: ExportViewAction) => void
}

type ExportPanelProps = {
  desktop: boolean
  close: () => void
  titleId: string
  children: ReactNode
}

const formats = { png: "PNG", svg: "SVG", jpg: "JPG" } satisfies Record<ExportFormat, string>
const maximumQuality = 100
const exportMargin = 32
const kib = 1024
const mib = kib ** 2
const byteCount = new Intl.NumberFormat("ko-KR")

function compactCapacity(bytes: number) {
  if (bytes >= mib) return `${(bytes / mib).toFixed(1)} MiB`
  if (bytes >= kib) return `${(bytes / kib).toFixed(1)} KiB`
  return `${bytes} B`
}

export function ImageExport({ document, close, desktop, active }: ImageExportProps) {
  const [view, setView] = useState<ExportView>()
  const tracksContent = active || view !== undefined
  const memoBodies = useMemo(() => (
    tracksContent ? readMemoBodies(document.memoUpdates) : undefined
  ), [document.memoUpdates, tracksContent])
  const content = useMemo(() => {
    if (!memoBodies) return undefined
    return { key: exportContentKey(document, memoBodies), memoBodies }
  }, [document, memoBodies])
  const current = view?.contentKey === content?.key ? view : undefined
  if (view && !current) setView(undefined)
  if (!active || !content) return null

  const currentView = current ?? { contentKey: content.key, previewZoom: defaultPreviewZoom }

  function updateView(action: ExportViewAction) {
    setView((previous) => {
      const { contentKey } = currentView
      const stored = previous?.contentKey === contentKey ? previous : undefined
      const selection = action.type === "zoom"
        ? selectionForContent(stored, contentKey)
        : updateExportSelection(stored, contentKey, action)
      const previewZoom = action.type === "zoom" ? action.value : (stored?.previewZoom ?? defaultPreviewZoom)
      if (!selection.applied && !selection.draft && previewZoom === defaultPreviewZoom) return undefined
      return { ...selection, previewZoom }
    })
  }

  return <ImageExportDialog document={document} desktop={desktop} close={close}
    memoBodies={content.memoBodies} view={currentView} updateView={updateView} />
}

function ImageExportDialog({ document, close, desktop, memoBodies, view, updateView }: ImageExportDialogProps) {
  const titleId = useId()
  const [format, setFormat] = useState<ExportFormat>("png")
  const [quality, setQuality] = useState(maximumQuality)
  const [rangeOpen, setRangeOpen] = useState(false)
  const { contentKey, applied, draft, previewZoom } = view
  const images = useMemo(() => exportImages(document, { memoBodies }), [document, memoBodies])
  const sourceBounds = useMemo(() => requestBounds(images, exportMargin), [images])
  const selectedBounds = useMemo(() => sourceBounds && selectionInBounds(applied, sourceBounds), [applied, sourceBounds])
  const bounds = desktop ? selectedBounds : sourceBounds
  const selectionRegion = (desktop && sourceBounds) && selectionInBounds(draft ?? applied, sourceBounds)
  const zoomControl = { value: previewZoom, onChange: (value: number) => updateView({ type: "zoom", value }) }

  function openRangeEditor() {
    updateView({ type: "open" })
    setRangeOpen(true)
  }

  function cancelRangeEditor() {
    updateView({ type: "cancel" })
    setRangeOpen(false)
  }

  function applyRangeEditor() {
    if (sourceBounds) updateView({ type: "apply", bounds: sourceBounds })
    setRangeOpen(false)
  }

  function resetRangeEditor() {
    if (sourceBounds) updateView({ type: "change", region: sourceBounds })
  }

  const settings = useMemo(() => {
    const theme = getComputedStyle(window.document.documentElement)
    return {
      ...exportRequestFormat(format, quality), images,
      ink: theme.getPropertyValue("--text").trim(),
      memoTypography: {
        fontFamily: theme.getPropertyValue("--memo-font-family").trim(),
        lineHeightRatio: Number(theme.getPropertyValue("--memo-line-height")),
      },
    }
  }, [format, images, quality])
  const request = useMemo<ExportRequest | undefined>(() => {
    if (bounds && fitsOutput(bounds)) return { ...settings, bounds }
  }, [bounds, settings])
  const { fontFamily, lineHeightRatio } = settings.memoTypography
  const clippedMemo = useMemo(() => {
    if (bounds && fitsOutput(bounds)) return hasClippedMemo(images, bounds, format, { fontFamily, lineHeightRatio })
  }, [images, bounds, format, fontFamily, lineHeightRatio])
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
  return <ExportPanel desktop={desktop} close={close} titleId={titleId}>
    <section id={desktop ? "image-export-content" : undefined} className="image-export" aria-label="이미지 내보내기 설정">
      <div className="image-export-content">
        <PanelHeading title="이미지 내보내기" titleId={titleId} close="dialog" autoFocus />
        <div className="image-export-settings">
          {sourceBounds && bounds && desktop && (
            <div className="image-export-preview-group">
              <div className="image-export-preview-heading">
                <h3>미리보기</h3>
                {!sameRect(bounds, sourceBounds) && <IconButton className="image-export-range-reset"
                  aria-label="범위 초기화" onPress={() => updateView({ type: "reset" })}>
                  <RotateCcw aria-hidden="true" />
                </IconButton>}
              </div>
              <ExportPreview url={outputUrl ?? sourceUrl} loading={!current && !source && !outputUrl && !sourceUrl}
                aspectRatio={outputUrl ? bounds.width / bounds.height : sourceBounds.width / sourceBounds.height}
                contentKey={contentKey} zoomControl={zoomControl} onOpenRange={openRangeEditor} />
            </div>
          )}
          <RadioChoices label="파일 형식" value={format} onChange={(value) => {
            const next = (Object.keys(formats) as ExportFormat[]).find((key) => key === value)
            if (next) setFormat(next)
          }}>
            {Object.entries(formats).map(([key, label]) => <Radio key={key} value={key}>{label}</Radio>)}
          </RadioChoices>
          {format === "jpg" && <p className="image-export-jpg-note">흰 배경. 압축 시 화질이 낮아질 수 있습니다.</p>}
          <PercentSlider label="전체 JPG 품질" minValue={0} value={format === "jpg" ? quality : maximumQuality}
            isDisabled={format !== "jpg"} onChange={setQuality} />
          <div className="image-export-output">
            <div className="image-export-notices">
              {!bounds && <p>내보낼 이미지를 추가해 주세요.</p>}
              {bounds && !request && <p role="alert">{desktop
                ? "출력 크기 한도를 넘었습니다. 내보내기 범위나 배치를 조정해 주세요."
                : "출력 크기 한도를 넘었습니다. 시트를 닫고 캔버스 배치를 조정해 주세요."}</p>}
              {((current && "failed" in current) || (source && "failed" in source)) && <p role="alert">이미지를 내보낼 수 없습니다.</p>}
              {clippedMemo && <p role="alert">메모가 일부 잘립니다.</p>}
              {tooLarge && <p role="alert">{desktop
                ? "64 MiB를 초과했습니다. 영역이나 형식을 조정해 주세요."
                : "파일 크기가 64 MiB를 초과했습니다. 형식을 바꾸거나, 시트를 닫고 캔버스 배치를 조정해 주세요."}</p>}
            </div>
            {sourceBounds && bounds && !desktop && (
              <ExportPreview url={outputUrl ?? sourceUrl} loading={!outputUrl && !sourceUrl && !source}
                aspectRatio={sourceBounds.width / sourceBounds.height} contentKey={contentKey} zoomControl={zoomControl} />
            )}
          </div>
        </div>
        <footer className="image-export-footer">
          <div className="image-export-file">
            <p className="image-export-filename">{filename}</p>
            <div className="image-export-metadata">
              {bounds && <>
                <span className="image-export-detailed-metadata">{bounds.width} × {bounds.height}px</span>
                <span className="image-export-compact-metadata" aria-hidden="true">{bounds.width}×{bounds.height}px</span>
              </>}
              {request && !current && <span role="status">용량 계산 중</span>}
              {output && <>
                <span className="image-export-detailed-metadata">예상 용량 {byteCount.format(output.size)}바이트{output.size >= mib && (
                  <span className="image-export-mib"> ({(output.size / mib).toFixed(2)} MiB)</span>
                )}</span>
                <span className="image-export-compact-metadata" aria-hidden="true">{compactCapacity(output.size)}</span>
              </>}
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
      onChange={(region) => updateView({ type: "change", region })} onCancel={cancelRangeEditor}
      onApply={applyRangeEditor} onReset={resetRangeEditor} />}
  </ExportPanel>
}

function ExportPanel({ desktop, close, titleId, children }: ExportPanelProps) {
  return desktop
    ? <ExportOffcanvas close={close}>{children}</ExportOffcanvas>
    : <ExportBottomSheet close={close} labelledBy={titleId}>{children}</ExportBottomSheet>
}
