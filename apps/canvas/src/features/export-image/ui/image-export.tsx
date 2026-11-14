import { Button } from "react-aria-components/Button"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { NumberField } from "react-aria-components/NumberField"
import { PercentSlider } from "@/shared/ui"
import { useMemo, useState } from "react"

import type { ProjectDocument } from "@/entities/project"

import { Choice } from "@/shared/ui"
import { fitsOutput, maximumExportBytes, maximumExportMargin } from "@/shared/export"
import { exportImages, requestBounds, type ExportFormat, type ExportRequest, type Region } from "../model/request"
import { downloadBlob, downloadName } from "@/shared/download"

import { usePreview } from "../model/use-preview"
import { ExportPreview } from "./export-preview"

type Scope = "all" | Region["kind"]
type Props = {
  document: ProjectDocument
  region?: Region
  selectScope: (scope: Scope) => void
  scope: Scope
  close: () => void
}
const formats = { png: "PNG", svg: "SVG", jpg: "JPG" } satisfies Record<ExportFormat, string>
const scopes = { all: "전체", rectangle: "사각형", ellipse: "원형", freehand: "자유형" } satisfies Record<Scope, string>
const maximumQuality = 100
const mib = 1024 ** 2
const byteCount = new Intl.NumberFormat("ko-KR")

export function ImageExport({ document, region, selectScope, scope, close }: Props) {
  const [format, setFormat] = useState<ExportFormat>("png")
  const [margin, setMargin] = useState(0)
  const [quality, setQuality] = useState(maximumQuality)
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

  const current = usePreview(request)
  const result = current && "result" in current ? current.result : undefined
  const output = result?.blob
  const filename = downloadName(document.project.title, format)
  const tooLarge = output && output.size > maximumExportBytes

  return <section className="image-export" aria-label="이미지 내보내기 설정">
    <header className="image-export-header">
      <h2>이미지 내보내기</h2>
      <Button type="button" onPress={close}>닫기</Button>
    </header>
    {bounds && current && "url" in current && current.url && (
      <ExportPreview url={current.url} aspectRatio={bounds.width / bounds.height} />
    )}
    <Choice label="범위" value={scope} options={scopes} onChange={selectScope} />
    <Choice label="형식" value={format} options={formats} onChange={setFormat} />
    {scope === "all" && <NumberField className="export-number" minValue={0} maxValue={maximumExportMargin}
      step={1} value={margin} onChange={(value) => {
        if (Number.isInteger(value)) setMargin(value)
      }}>
      <Label>여백 (px)</Label>
      <Input className="control-field" />
    </NumberField>}
    {format === "jpg" && <>
      <p>JPG는 흰색 배경으로 저장되며 손실 압축을 적용합니다.</p>
      <PercentSlider label="전체 JPG 품질" minValue={1} value={quality} onChange={setQuality} />
    </>}
    <div className="image-export-file">
      <p>{filename}</p>
      {bounds && <p>{bounds.width} × {bounds.height}px</p>}
      {output && <p>예상 용량 {byteCount.format(output.size)}바이트{output.size >= mib && (
        <> ({(output.size / mib).toFixed(2)} MiB)</>
      )}</p>}
    </div>
    {!bounds && <p>{scope === "all" ? "내보낼 이미지를 추가해 주세요." : "캔버스에서 내보낼 영역을 그려 주세요."}</p>}
    {bounds && !request && <p role="alert">출력 크기 한도를 넘었습니다. 선택 영역이나 배치를 조정해 주세요.</p>}
    {request && !current && <p role="status">미리보기를 만드는 중입니다.</p>}
    {current && "failed" in current && <p role="alert">이미지를 내보낼 수 없습니다.</p>}
    {result?.clippedMemo && <p role="alert">표시 영역을 넘는 메모는 일부 잘립니다.</p>}
    {tooLarge && <p role="alert">64 MiB를 초과했습니다. 영역이나 형식을 조정해 주세요.</p>}
    <Button className="image-export-save" type="button" isDisabled={!output || !!tooLarge} onPress={() => {
      if (output && !tooLarge) downloadBlob(output, filename)
    }}>이미지 저장</Button>
  </section>
}
