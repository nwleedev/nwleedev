import { ChevronLeft, CircleAlert, Download, Info, TriangleAlert } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Radio } from "react-aria-components/RadioGroup"
import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react"

import { readMemoBodies, type ProjectDocument } from "@/entities/project"

import { IconButton, PanelHeading, PercentSlider, RadioChoices, useToast } from "@/shared/ui"
import { fitsOutput, maximumExportBytes } from "@/shared/export"
import { readMemoTypography } from "@/shared/styles"
import { exportImages, requestBounds, type ExportFormat, type ExportRequest } from "../model/request"
import { downloadBlob, downloadName } from "@/shared/download"

import { hasClippedMemo } from "../model/memo-layout"
import { selectionInBounds } from "../model/resize-selection"
import {
  defaultPreviewZoom, exportContentKey, sameRect, selectionForContent, updateExportSelection,
  type ExportSelectionAction, type ExportSelectionState,
} from "../model/export-selection-state"
import { exportRequestFormat } from "../model/export-quality"
import { useRenderExport } from "../model/render-context"
import { usePreview } from "../model/use-preview"
import { ExportFile, ExportLimitList, ExportLimits } from "./export-file"
import { ExportPanel } from "./export-panel"
import { ExportPreview } from "./export-preview"
import { ExportRangeDialog } from "./export-range-dialog"
import { ExportScroll } from "./export-scroll"
import { PreviewSelection } from "./preview-selection"
import { PreviewSessionProvider } from "./preview-session"
import "./image-export.css"

type ImageExportProps = {
  document: ProjectDocument
  close: () => void
  desktop: boolean
  active: boolean
}

type ExportView = ExportSelectionState & { previewZoom: number }
type ExportViewAction = ExportSelectionAction | { type: "zoom"; value: number }
type ImageExportDialogProps = Omit<ImageExportProps, "active"> & Pick<ExportSelectionState, "applied" | "draft"> & {
  memoBodies: ReadonlyMap<string, string>
  saving: boolean
  saveMobileExport: (request: ExportRequest, filename: string) => boolean
  updateView: (action: ExportViewAction) => void
}

const formats = { png: "PNG", svg: "SVG", jpg: "JPG" } satisfies Record<ExportFormat, string>
const maximumQuality = 100
const exportMargin = 32
const defaultPreviewAspect = 16 / 10
const exportTooLargeMessage = "파일 크기가 64 MiB를 초과했습니다. 형식이나 배치를 바꿔 주세요."
const exportEncodingFailure = "이미지 파일을 생성하지 못했습니다."
const exportDownloadFailure = "다운로드를 요청하지 못했습니다. 이미지 저장을 다시 눌러 주세요."

function useExportDownload() {
  const renderExport = useRenderExport()
  const showToast = useToast()
  const [pending, setPending] = useState(false)
  const controller = useRef<AbortController | undefined>(undefined)

  useLayoutEffect(() => () => {
    const current = controller.current
    controller.current = undefined
    current?.abort()
  }, [])

  const start = useCallback((request: ExportRequest, filename: string) => {
    if (controller.current) return false

    const current = new AbortController()
    controller.current = current
    setPending(true)
    showToast("이미지 저장을 시작합니다.", "info")

    void (async () => {
      try {
        const result = await renderExport(request, current.signal)
        if (current.signal.aborted) return
        if (result.blob.size > maximumExportBytes) {
          showToast(exportTooLargeMessage, "error")
          return
        }
        try {
          downloadBlob(result.blob, filename)
        } catch {
          showToast(exportDownloadFailure, "error")
        }
      } catch {
        if (!current.signal.aborted) showToast(exportEncodingFailure, "error")
      } finally {
        if (controller.current === current) {
          controller.current = undefined
          setPending(false)
        }
      }
    })()

    return true
  }, [renderExport, showToast])

  return { pending, start }
}

export function ImageExport({ document, close, desktop, active }: ImageExportProps) {
  const exportDownload = useExportDownload()
  const [view, setView] = useState<ExportView>()
  const tracksContent = active || view !== undefined
  const memoBodies = useMemo(() => (
    tracksContent ? readMemoBodies(document.memoUpdates) : undefined
  ), [document.memoUpdates, tracksContent])
  const content = useMemo(() => {
    if (!memoBodies) return undefined
    return { key: exportContentKey(document, memoBodies), memoBodies }
  }, [document, memoBodies])
  const contentKey = content?.key
  const updateView = useCallback((action: ExportViewAction) => {
    if (contentKey === undefined) return
    setView((previous) => {
      const stored = previous?.contentKey === contentKey ? previous : undefined
      const selection = action.type === "zoom"
        ? selectionForContent(stored, contentKey)
        : updateExportSelection(stored, contentKey, action)
      const previewZoom = action.type === "zoom" ? action.value : (stored?.previewZoom ?? defaultPreviewZoom)
      if (!selection.applied && !selection.draft && previewZoom === defaultPreviewZoom) return undefined
      return { ...selection, previewZoom }
    })
  }, [contentKey])
  const setPreviewZoom = useCallback((value: number) => updateView({ type: "zoom", value }), [updateView])

  const current = view?.contentKey === contentKey ? view : undefined
  if (view && !current) setView(undefined)
  if (!active || !content) return null

  return <PreviewSessionProvider contentKey={content.key} zoom={current?.previewZoom ?? defaultPreviewZoom} setZoom={setPreviewZoom}>
    <ImageExportDialog document={document} desktop={desktop} close={close}
      memoBodies={content.memoBodies} applied={current?.applied} draft={current?.draft} updateView={updateView}
      saving={exportDownload.pending} saveMobileExport={exportDownload.start} />
  </PreviewSessionProvider>
}

const ImageExportDialog = memo(function ImageExportDialog({ document, close, desktop, memoBodies, applied, draft,
  saving, saveMobileExport, updateView }: ImageExportDialogProps) {
  const titleId = useId()
  const [format, setFormat] = useState<ExportFormat>("png")
  const [quality, setQuality] = useState(maximumQuality)
  const [rangeOpen, setRangeOpen] = useState(false)
  const [showLimits, setShowLimits] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const limitsTrigger = useRef<HTMLButtonElement>(null)
  const limitsBack = useRef<HTMLButtonElement>(null)
  const restoreLimitsFocus = useRef(false)
  const limitsOpen = !desktop && showLimits
  useLayoutEffect(() => {
    if (limitsOpen) {
      limitsBack.current?.focus()
    } else if (restoreLimitsFocus.current) {
      restoreLimitsFocus.current = false
      limitsTrigger.current?.focus()
    }
  }, [limitsOpen])
  const images = useMemo(() => exportImages(document, { memoBodies }), [document, memoBodies])
  const sourceBounds = useMemo(() => requestBounds(images, exportMargin), [images])
  const selectedBounds = useMemo(() => sourceBounds && selectionInBounds(applied, sourceBounds), [applied, sourceBounds])
  const bounds = desktop ? selectedBounds : sourceBounds
  const selectionRegion = (desktop && sourceBounds) && selectionInBounds(draft ?? applied, sourceBounds)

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
      memoTypography: readMemoTypography(theme),
    }
  }, [format, images, quality])
  const request = useMemo<ExportRequest | undefined>(() => {
    if (bounds && fitsOutput(bounds)) return { ...settings, bounds }
  }, [bounds, settings])
  const previewRequest = useMemo(() => {
    if (request && !desktop) return { ...request, previewOnly: true }
    return request
  }, [desktop, request])
  const { fontFamily, lineHeightRatio } = settings.memoTypography
  const clippedMemo = useMemo(() => {
    if (bounds && fitsOutput(bounds)) return hasClippedMemo(images, bounds, format, { fontFamily, lineHeightRatio })
  }, [images, bounds, format, fontFamily, lineHeightRatio])
  const outputPreview = usePreview(previewRequest)
  const current = outputPreview.current
  const output = current && "result" in current ? current.result.blob : undefined
  const failed = Boolean(current && "failed" in current)
  const filename = downloadName(document.project.title, format)
  const tooLarge = desktop && output !== undefined && output.size > maximumExportBytes
  const needsSource = !request || (desktop && (rangeOpen || tooLarge))
  const sourceRequest = useMemo<ExportRequest | undefined>(() => {
    if (sourceBounds && needsSource) return { ...settings, bounds: sourceBounds, previewOnly: true }
  }, [needsSource, settings, sourceBounds])
  const sourcePreview = usePreview(sourceRequest)
  const sourceFailed = Boolean(sourcePreview.current && "failed" in sourcePreview.current)
  const previewImage = sourcePreview.image && (!request || tooLarge)
    ? sourcePreview.image
    : (outputPreview.image ?? sourcePreview.image)
  const previewBounds = previewImage?.request.bounds ?? bounds
  const previewLoading = Boolean((request && !current) || (sourceRequest && !sourcePreview.current))
  const retryPreview = failed ? outputPreview.retry : (sourceFailed ? sourcePreview.retry : undefined)
  const rangeImage = sourcePreview.image ?? (
    outputPreview.image && sourceBounds && sameRect(outputPreview.image.request.bounds, sourceBounds) ? outputPreview.image : undefined
  )
  const [failedDownload, setFailedDownload] = useState<ExportRequest>()
  const downloadFailed = request !== undefined && request === failedDownload
  const notice = getNotice({ desktop, hasBounds: Boolean(bounds), hasRequest: Boolean(request), failed, tooLarge, downloadFailed })
  const saveDisabled = desktop
    ? !output || tooLarge
    : !request || saving

  function closeLimits() {
    restoreLimitsFocus.current = true
    setShowLimits(false)
  }

  function saveImage() {
    if (!request || tooLarge || saving) return
    if (desktop) {
      if (!output) return
      try {
        downloadBlob(output, filename)
        setFailedDownload(undefined)
      } catch {
        setFailedDownload(request)
      }
      return
    }
    if (!saveMobileExport(request, filename)) return
    close()
  }

  return <ExportPanel desktop={desktop} close={close} labelledBy={titleId} onDetailEscape={limitsOpen ? closeLimits : undefined}>
    <section ref={panel} id={desktop ? "image-export-content" : undefined} className="image-export" aria-label="이미지 내보내기 설정">
      <div className="image-export-content">
        <PanelHeading title={limitsOpen ? "파일 한도 상세" : "이미지 내보내기"} titleId={titleId}
          close="dialog" closeLabel="이미지 내보내기 닫기" autoFocus>
          {limitsOpen && (
            <IconButton ref={limitsBack} aria-label="내보내기 설정으로 돌아가기" onPress={closeLimits}>
              <ChevronLeft aria-hidden="true" />
            </IconButton>
          )}
        </PanelHeading>
        <ExportScroll mobile={!desktop} hidden={limitsOpen}>
          <ExportPreview url={previewImage?.url} loading={previewLoading} retry={retryPreview}
            format={previewImage?.request.format ?? format}
            aspectRatio={previewBounds ? previewBounds.width / previewBounds.height : defaultPreviewAspect}
            mobile={!desktop}
            onOpenRange={desktop && sourceBounds ? openRangeEditor : undefined}
            onResetRange={desktop && applied ? () => updateView({ type: "reset" }) : undefined} />
          <div className="image-export-controls">
            <RadioChoices label="파일 형식" value={format} onChange={(value) => {
              const next = (Object.keys(formats) as ExportFormat[]).find((key) => key === value)
              if (next) setFormat(next)
            }}>
              {Object.entries(formats).map(([key, label]) => <Radio key={key} value={key}>{label}</Radio>)}
            </RadioChoices>
            <PercentSlider label="전체 JPG 품질" minValue={0} value={format === "jpg" ? quality : maximumQuality} formatValue={String}
              isDisabled={format !== "jpg"} onChange={setQuality} />
            {format === "jpg" && <p className="image-export-jpg-note">JPG는 손실 압축으로 이미지 품질이 달라질 수 있습니다.</p>}
          </div>
          <footer className="image-export-footer">
            <ExportFile filename={filename} bounds={bounds}>
              {desktop ? <ExportLimits anchor={panel} bounds={bounds} /> :
                <IconButton ref={limitsTrigger} className="image-export-limits" aria-label="한도 상세" onPress={() => setShowLimits(true)}>
                  <Info aria-hidden="true" />
                </IconButton>}
            </ExportFile>
            <div className="image-export-notices">
              <p role="alert">{clippedMemo && <><TriangleAlert aria-hidden="true" />메모가 일부 잘립니다.</>}</p>
              <p role={bounds ? "alert" : undefined}>{notice && <><CircleAlert aria-hidden="true" />{notice}</>}</p>
            </div>
            <Button className="image-export-save" type="button" isDisabled={saveDisabled} onPress={saveImage}>
              <Download aria-hidden="true" />
              이미지 저장
            </Button>
          </footer>
        </ExportScroll>
        {limitsOpen && <section className="image-export-limit-screen" aria-label="파일 한도 상세">
          <ExportLimitList bounds={bounds} />
        </section>}
      </div>
    </section>
    {desktop && sourceBounds && selectionRegion && <ExportRangeDialog open={rangeOpen}
      onCancel={cancelRangeEditor} onApply={applyRangeEditor}>
      <ExportPreview url={rangeImage?.url} loading={Boolean(sourceRequest && !sourcePreview.current)}
        retry={sourceFailed ? sourcePreview.retry : undefined} format={rangeImage?.request.format ?? format}
        aspectRatio={sourceBounds.width / sourceBounds.height} onResetRange={resetRangeEditor} rangeEditor>
        <PreviewSelection source={sourceBounds} region={selectionRegion} onChange={(region) => updateView({ type: "change", region })} />
      </ExportPreview>
    </ExportRangeDialog>}
  </ExportPanel>
})

type NoticeState = {
  desktop: boolean
  hasBounds: boolean
  hasRequest: boolean
  failed: boolean
  tooLarge: boolean
  downloadFailed: boolean
}

function getNotice({ desktop, hasBounds, hasRequest, failed, tooLarge, downloadFailed }: NoticeState) {
  if (!hasBounds) return "내보낼 이미지를 추가해 주세요."
  if (!hasRequest) return desktop
    ? "출력 크기 한도를 넘었습니다. 출력 범위나 배치를 조정해 주세요."
    : "출력 크기 한도를 넘었습니다. 시트를 닫고 배치를 조정해 주세요."
  if (failed) return desktop
    ? "이미지 파일 생성에 실패했습니다. 미리보기에서 다시 시도해 주세요."
    : "미리보기 생성에 실패했습니다. 미리보기에서 다시 시도해 주세요."
  if (tooLarge) return "파일 크기가 64 MiB를 초과했습니다. 범위나 형식을 바꿔 주세요."
  if (downloadFailed) return "다운로드를 요청하지 못했습니다. 이미지 저장을 다시 눌러 주세요."
}
