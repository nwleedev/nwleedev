import { Button } from "react-aria-components/Button"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { NumberField } from "react-aria-components/NumberField"
import { Radio, RadioGroup } from "react-aria-components/RadioGroup"
import { useLayoutEffect, useMemo, useRef, useState } from "react"

import type { ProjectDocument } from "@/entities/project"

import { Choice, PanelHeading, PercentSlider } from "@/shared/ui"
import { fitsOutput, maximumExportBytes, maximumExportMargin } from "@/shared/export"
import { exportImages, requestBounds, type ExportFormat, type ExportRequest, type Region } from "../model/request"
import { downloadBlob, downloadName } from "@/shared/download"

import { hasClippedMemo } from "../model/memo-layout"
import { usePreview } from "../model/use-preview"
import { ExportPreview } from "./export-preview"

type Scope = "all" | Region["kind"]
type Props = {
  document: ProjectDocument
  region?: Region
  selectScope: (scope: Scope) => void
  scope: Scope
  close: () => void
  drawing: boolean
  startDrawing: () => void
}
const formats = { png: "PNG", svg: "SVG", jpg: "JPG" } satisfies Record<ExportFormat, string>
const shapes = { rectangle: "사각형", ellipse: "원형", freehand: "자유형" } satisfies Record<Region["kind"], string>
const maximumQuality = 100
const mib = 1024 ** 2
const byteCount = new Intl.NumberFormat("ko-KR")

export function ImageExport({ document, region, selectScope, scope, close, drawing, startDrawing }: Props) {
  const [format, setFormat] = useState<ExportFormat>("png")
  const [margin, setMargin] = useState(0)
  const [quality, setQuality] = useState(maximumQuality)
  const drawTrigger = useRef<HTMLButtonElement>(null)
  const cancelDrawing = useRef<HTMLButtonElement>(null)
  const wasDrawing = useRef(false)

  useLayoutEffect(() => {
    if (drawing) cancelDrawing.current?.focus()
    else if (wasDrawing.current) drawTrigger.current?.focus()
    wasDrawing.current = drawing
  }, [drawing])
  const images = useMemo(() => exportImages(document), [document])
  const bounds = useMemo(() => {
    if (scope === "all") return requestBounds(images, margin)
    if (region?.kind === scope) return requestBounds(images, 0, region)
  }, [images, margin, region, scope])
  const request = useMemo<ExportRequest | undefined>(() => {
    if (!bounds || !fitsOutput(bounds)) return undefined
    const theme = getComputedStyle(window.document.documentElement)
    return {
      bounds, region: scope === "all" ? undefined : region, format, quality: quality / maximumQuality,
      images,
      ink: theme.getPropertyValue("--text").trim(),
      paper: theme.getPropertyValue("--surface").trim(),
    }
  }, [bounds, format, images, quality, region, scope])

  const clippedMemo = useMemo(() => bounds && fitsOutput(bounds) && hasClippedMemo(images, bounds), [images, bounds])
  const current = usePreview(request)
  const result = current && "result" in current ? current.result : undefined
  const output = result?.blob
  const filename = downloadName(document.project.title, format)
  const tooLarge = output && output.size > maximumExportBytes

  return <section className="image-export" aria-label="이미지 내보내기 설정" data-drawing={drawing}>
    <div className="image-export-content" hidden={drawing}>
      <PanelHeading title="이미지 내보내기" close={close} autoFocus />
      {bounds && request && (
        <ExportPreview url={current && "url" in current ? current.url : undefined}
          loading={!current} aspectRatio={bounds.width / bounds.height} />
      )}
      <RadioGroup className="export-option-group" orientation="horizontal" value={format} onChange={(value) => {
        const next = (Object.keys(formats) as ExportFormat[]).find((key) => key === value)
        if (next) setFormat(next)
      }}>
        <Label>파일 형식</Label>
        <div className="export-option-list">
          {Object.entries(formats).map(([key, label]) => <Radio key={key} value={key}>{label}</Radio>)}
        </div>
      </RadioGroup>
      <RadioGroup className="export-option-group" orientation="horizontal" value={scope === "all" ? "all" : "region"}
        onChange={(value) => selectScope(value === "all" ? "all" : "rectangle")}>
        <Label>내보내기 범위</Label>
        <div className="export-option-list">
          <Radio value="all">전체</Radio>
          <Radio value="region">선택 영역</Radio>
        </div>
      </RadioGroup>
      {scope !== "all" && <div className="export-region-options">
        <Choice label="선택 영역 모양" value={scope} options={shapes} onChange={selectScope} />
        <Button ref={drawTrigger} type="button" className="control-button" onPress={startDrawing}>영역 그리기</Button>
      </div>}
      {scope === "all" && <NumberField className="export-number" minValue={0} maxValue={maximumExportMargin}
        step={1} value={margin} onChange={(value) => {
          if (Number.isInteger(value)) setMargin(value)
        }}>
        <Label>균일 여백</Label>
        <div className="export-margin-input"><Input className="control-field" aria-label="균일 여백 (px)" /><span>px</span></div>
      </NumberField>}
      {format === "jpg" && <>
        <p>JPG는 흰색 배경으로 저장되며 손실 압축을 적용합니다.</p>
        <PercentSlider label="전체 JPG 품질" minValue={1} value={quality} onChange={setQuality} />
      </>}
      {!bounds && <p>{scope === "all" ? "내보낼 이미지를 추가해 주세요." : "캔버스에서 내보낼 영역을 그려 주세요."}</p>}
      {bounds && !request && <p role="alert">출력 크기 한도를 넘었습니다. 선택 영역이나 배치를 조정해 주세요.</p>}
      {current && "failed" in current && <p role="alert">이미지를 내보낼 수 없습니다.</p>}
      {clippedMemo && <p role="alert">표시 영역을 넘는 메모는 일부 잘립니다.</p>}
      {tooLarge && <p role="alert">64 MiB를 초과했습니다. 영역이나 형식을 조정해 주세요.</p>}
      <footer className="image-export-footer">
        <div className="image-export-file">
          <p>{filename}</p>
          {bounds && <p>{bounds.width} × {bounds.height}px</p>}
          {output && <p>예상 용량 {byteCount.format(output.size)}바이트{output.size >= mib && (
            <> ({(output.size / mib).toFixed(2)} MiB)</>
          )}</p>}
        </div>
        <Button className="image-export-save" type="button" isDisabled={!output || !!tooLarge} onPress={() => {
          if (output && !tooLarge) downloadBlob(output, filename)
        }}>이미지 저장</Button>
      </footer>
    </div>
    {drawing && <Button ref={cancelDrawing} className="control-button" type="button" onPress={close}>영역 그리기 취소</Button>}
  </section>
}
