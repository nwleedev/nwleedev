import { useId, useState } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup"
import { Check, CircleAlert, Crop, Ratio, RotateCcw, StretchHorizontal } from "lucide-react"

import { resizePlacementAtWidth, type Asset, type Placement, type PlacementGeometry, type PlacementResizeMode } from "@/entities/project"
import { IconButton, LabeledTextField, PercentSlider } from "@/shared/ui"
import { Input } from "react-aria-components/Input"

const fullScale = 100
const minimumWidth = 1
const sliderHeadroom = 2
const ratioStep = 0.01
const dimensions = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 })

type ImageSizeProps = {
  original: Asset
  placement: Placement
  mode: PlacementResizeMode
  save: (id: string, change: PlacementGeometry) => Promise<number | false>
  onModeChange: (mode: PlacementResizeMode) => void
}

type Dimension = "width" | "height"

type ImageDimensionFieldProps = {
  dimension: Dimension
  placement: Placement
  mode: PlacementResizeMode
  draft: string | undefined
  errorId?: string
  onDraftChange: (value: string) => void
  onCommit: (dimension: Dimension, input: HTMLInputElement) => void
}

function ImageDimensionField({ dimension, placement, mode, draft, errorId, onDraftChange, onCommit }: ImageDimensionFieldProps) {
  const label = dimension === "width" ? "이미지 너비 (px)" : "이미지 높이 (px)"

  return <LabeledTextField label={label} value={draft ?? String(placement[dimension])} onChange={onDraftChange}>
    <Input className="control-field" type="number" min={minimumWidth} max={mode === "crop" ? placement[dimension] : undefined} step="any"
      aria-invalid={errorId ? true : undefined} aria-describedby={errorId}
      onBlur={({ currentTarget }) => onCommit(dimension, currentTarget)}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return
        const input = event.currentTarget
        if (input.validity.valid && Number.isFinite(input.valueAsNumber)) input.blur()
        else onCommit(dimension, input)
      }} />
  </LabeledTextField>
}

export function ImageSize({ original, placement, mode, save, onModeChange }: ImageSizeProps) {
  const [widthDraft, setWidthDraft] = useState<string>()
  const [heightDraft, setHeightDraft] = useState<string>()
  const [draft, setDraft] = useState<number>()
  const [invalidDimension, setInvalidDimension] = useState<Dimension>()
  const errorId = useId()
  const minimumRatio = (minimumWidth / original.originalWidth) * fullScale
  const minimum = Math.floor(minimumRatio / ratioStep) * ratioStep
  const percent = (placement.width / original.originalWidth) * fullScale

  function widthAtRatio(value: number) {
    return Math.max(minimumWidth, (value / fullScale) * original.originalWidth)
  }

  function saveWidth(width: number) {
    if (width === placement.width) return undefined
    return save(placement.id, { kind: "dimension", dimension: "width", value: width, mode })
  }

  function saveDimension(dimension: Dimension, input: HTMLInputElement) {
    const value = input.valueAsNumber
    const setDraftValue = dimension === "width" ? setWidthDraft : setHeightDraft
    if (!input.validity.valid || !Number.isFinite(value)) {
      setInvalidDimension(dimension)
      return
    }
    setInvalidDimension((current) => current === dimension ? undefined : current)
    if (value === placement[dimension]) {
      setDraftValue(undefined)
      return
    }

    const submittedValue = input.value
    void save(placement.id, { kind: "dimension", dimension, value, mode }).finally(() => {
      setDraftValue((current) => current === submittedValue ? undefined : current)
    })
  }

  const size = draft === undefined ? placement : resizePlacementAtWidth(
    { ...placement, keepRatio: mode !== "free" },
    widthAtRatio(draft),
  )

  return <section className="editor-image-width" aria-label="이미지 크기">
    <ToggleButtonGroup className="editor-image-modes" aria-label="이미지 편집 모드" selectionMode="single" disallowEmptySelection
      selectedKeys={[mode]}
      onSelectionChange={(keys) => {
        if (keys.has("ratio")) onModeChange("ratio")
        else if (keys.has("free")) onModeChange("free")
        else if (keys.has("crop")) onModeChange("crop")
      }}>
      <ToggleButton id="ratio"><Ratio aria-hidden="true" />비율 유지<Check className="dimension-mode-check" aria-hidden="true" /></ToggleButton>
      <ToggleButton id="free"><StretchHorizontal aria-hidden="true" />비율 유지하지 않음<Check className="dimension-mode-check" aria-hidden="true" /></ToggleButton>
      <ToggleButton id="crop"><Crop aria-hidden="true" />자르기<Check className="dimension-mode-check" aria-hidden="true" /></ToggleButton>
    </ToggleButtonGroup>
    <div className="editor-size-fields">
      <ImageDimensionField dimension="width" placement={placement} mode={mode} draft={widthDraft}
        errorId={invalidDimension === "width" ? errorId : undefined} onDraftChange={setWidthDraft} onCommit={saveDimension} />
      <ImageDimensionField dimension="height" placement={placement} mode={mode} draft={heightDraft}
        errorId={invalidDimension === "height" ? errorId : undefined} onDraftChange={setHeightDraft} onCommit={saveDimension} />
    </div>
    <div className="editor-size-status">
      {invalidDimension && <p id={errorId} role="alert"><CircleAlert aria-hidden="true" />
        {mode === "crop" ? "현재 치수 이하의 양수를 입력해 주세요." : "1px 이상의 값을 입력해 주세요."}
      </p>}
    </div>
    <PercentSlider isDisabled={mode === "crop"} label="배치 비율" value={Math.max(minimum, draft ?? percent)} minValue={minimum} maxValue={Math.max(fullScale * sliderHeadroom, Math.ceil(percent / fullScale) * fullScale + fullScale)}
      step={ratioStep} formatValue={dimensions.format}
      onChange={setDraft} onChangeEnd={(value) => {
        const result = saveWidth(widthAtRatio(value))
        if (result) void result.finally(() => setDraft(undefined))
        else setDraft(undefined)
      }} />
    <div className="editor-image-dimensions">
      <span>현재 {dimensions.format(size.width)} × {dimensions.format(size.height)} px</span>
      <span>원본 {dimensions.format(original.originalWidth)} × {dimensions.format(original.originalHeight)} px</span>
    </div>
    <IconButton className="editor-image-reset" type="button" aria-label="원본 크기로 되돌리기"
      isDisabled={!placement.crop && placement.width === original.originalWidth && placement.height === original.originalHeight}
      onPress={() => void save(placement.id, { kind: "restore", size: { width: original.originalWidth, height: original.originalHeight } })}>
      <RotateCcw aria-hidden="true" />원본 크기로 되돌리기
    </IconButton>
  </section>
}
