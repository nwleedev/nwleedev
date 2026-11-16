import { Button } from "react-aria-components/Button"
import { Radio } from "react-aria-components/RadioGroup"
import { useMemo, useState } from "react"

import type { ProjectDocument, Rect } from "@/entities/project"

import { NumberInput, PanelHeading, PercentSlider, RadioChoices } from "@/shared/ui"
import { fitsOutput, maximumExportBytes, maximumExportMargin } from "@/shared/export"
import { exportImages, requestBounds, type ExportFormat, type ExportRequest } from "../model/request"
import { downloadBlob, downloadName } from "@/shared/download"

import { hasClippedMemo } from "../model/memo-layout"
import { selectionInBounds } from "../model/resize-selection"
import { usePreview } from "../model/use-preview"
import { ExportPreview } from "./export-preview"
import { PreviewSelection } from "./preview-selection"
import type { ExportScope } from "../model/use-export-session"

type Props = {
  document: ProjectDocument
  region?: Rect
  updateRegion: (region: Rect) => void
  selectScope: (scope: ExportScope) => void
  scope: ExportScope
  close: () => void
}
const formats = { png: "PNG", svg: "SVG", jpg: "JPG" } satisfies Record<ExportFormat, string>
const maximumQuality = 100
const mib = 1024 ** 2
const byteCount = new Intl.NumberFormat("ko-KR")

export function ImageExport({ document, region, updateRegion, selectScope, scope, close }: Props) {
  const [format, setFormat] = useState<ExportFormat>("png")
  const [margin, setMargin] = useState(0)
  const [quality, setQuality] = useState(maximumQuality)
  const images = useMemo(() => exportImages(document), [document])
  const sourceBounds = useMemo(() => requestBounds(images, 0), [images])
  const selectedBounds = useMemo(() => sourceBounds && selectionInBounds(region, sourceBounds), [region, sourceBounds])
  const bounds = useMemo(() => scope === "all" ? requestBounds(images, margin) : selectedBounds,
    [images, margin, scope, selectedBounds])
  const settings = useMemo(() => {
    const theme = getComputedStyle(window.document.documentElement)
    return {
      format, quality: quality / maximumQuality, images,
      ink: theme.getPropertyValue("--text").trim(),
      paper: theme.getPropertyValue("--surface").trim(),
    }
  }, [format, images, quality])
  const request = useMemo<ExportRequest | undefined>(() => {
    if (bounds && fitsOutput(bounds)) return { ...settings, bounds }
  }, [bounds, settings])
  const sourceRequest = useMemo<ExportRequest | undefined>(() => {
    if (scope === "region" && sourceBounds) return { ...settings, bounds: sourceBounds, previewOnly: true }
  }, [scope, settings, sourceBounds])
  const clippedMemo = useMemo(() => bounds && fitsOutput(bounds) && hasClippedMemo(images, bounds), [images, bounds])
  const current = usePreview(request)
  const source = usePreview(sourceRequest)
  const preview = scope === "all" ? current : source
  const previewBounds = scope === "all" ? bounds : sourceBounds
  const previewRequest = scope === "all" ? request : sourceRequest
  const result = current && "result" in current ? current.result : undefined
  const output = result?.blob
  const filename = downloadName(document.project.title, format)
  const tooLarge = output && output.size > maximumExportBytes

  return <section className="image-export" aria-label="이미지 내보내기 설정">
    <div className="image-export-content">
      <PanelHeading title="이미지 내보내기" close={close} autoFocus />
      <div className="image-export-settings">
        {previewBounds && previewRequest && (
          <ExportPreview url={preview && "url" in preview ? preview.url : undefined}
            loading={!preview} aspectRatio={previewBounds.width / previewBounds.height}>
            {scope === "region" && sourceBounds && selectedBounds && (
              <PreviewSelection source={sourceBounds} region={selectedBounds} onChange={updateRegion} />
            )}
          </ExportPreview>
        )}
        <RadioChoices label="파일 형식" value={format} onChange={(value) => {
          const next = (Object.keys(formats) as ExportFormat[]).find((key) => key === value)
          if (next) setFormat(next)
        }}>
          {Object.entries(formats).map(([key, label]) => <Radio key={key} value={key}>{label}</Radio>)}
        </RadioChoices>
        <RadioChoices label="내보내기 범위" value={scope === "all" ? "all" : "region"}
          onChange={(value) => selectScope(value === "all" ? "all" : "region")}>
          <Radio value="all">전체</Radio>
          <Radio value="region">선택 영역</Radio>
        </RadioChoices>
        {scope === "all" && <NumberInput className="export-number" label="균일 여백" unit="px" minValue={0} maxValue={maximumExportMargin}
          step={1} value={margin} onChange={(value) => {
            if (Number.isInteger(value)) setMargin(value)
          }} />}
        {format === "jpg" && <>
          <p>JPG는 흰색 배경으로 저장되며 손실 압축을 적용합니다.</p>
          <PercentSlider label="전체 JPG 품질" minValue={1} value={quality} onChange={setQuality} />
        </>}
        {!bounds && <p>내보낼 이미지를 추가해 주세요.</p>}
        {bounds && !request && <p role="alert">출력 크기 한도를 넘었습니다. 선택 영역이나 배치를 조정해 주세요.</p>}
        {((current && "failed" in current) || (source && "failed" in source)) && <p role="alert">이미지를 내보낼 수 없습니다.</p>}
        {clippedMemo && <p role="alert">표시 영역을 넘는 메모는 일부 잘립니다.</p>}
        {tooLarge && <p role="alert">64 MiB를 초과했습니다. 영역이나 형식을 조정해 주세요.</p>}
      </div>
      <footer className="image-export-footer">
        <div className="image-export-file">
          <p className="image-export-filename">{filename}</p>
          <div className="image-export-metadata">
            {bounds && <span>{bounds.width} × {bounds.height}px</span>}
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
}
