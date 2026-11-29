import { useState } from "react"
import { ToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup } from "react-aria-components/ToggleButtonGroup"
import { Crop, Ratio, RotateCcw, StretchHorizontal } from "lucide-react"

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
  onDraftChange: (value: string) => void
  onCommit: (dimension: Dimension, input: HTMLInputElement) => void
}

function ImageDimensionField({ dimension, placement, mode, draft, onDraftChange, onCommit }: ImageDimensionFieldProps) {
  const label = dimension === "width" ? "이미지 너비 (px)" : "이미지 높이 (px)"

  return <LabeledTextField label={label} value={draft ?? String(placement[dimension])} onChange={onDraftChange}>
    <Input className="control-field" type="number" min={minimumWidth} max={mode === "crop" ? placement[dimension] : undefined} step="any"
      onBlur={({ currentTarget }) => onCommit(dimension, currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur()
      }} />
  </LabeledTextField>
}

export function ImageSize({ original, placement, mode, save, onModeChange }: ImageSizeProps) {
  const [widthDraft, setWidthDraft] = useState<string>()
  const [heightDraft, setHeightDraft] = useState<string>()
  const [draft, setDraft] = useState<number>()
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
      setDraftValue(undefined)
      return
    }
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
    <div className="editor-image-size-heading">
      <h4>이미지 크기</h4>
      <IconButton className="control-button editor-image-reset" type="button" aria-label="원본 크기로 복원"
        isDisabled={!placement.crop && placement.width === original.originalWidth && placement.height === original.originalHeight}
        onPress={() => void save(placement.id, { kind: "restore", size: { width: original.originalWidth, height: original.originalHeight } })}>
        <RotateCcw aria-hidden="true" />
      </IconButton>
    </div>
    <ToggleButtonGroup className="editor-image-modes" aria-label="이미지 편집 모드" selectionMode="single" disallowEmptySelection
      selectedKeys={[mode]}
      onSelectionChange={(keys) => {
        if (keys.has("ratio")) onModeChange("ratio")
        else if (keys.has("free")) onModeChange("free")
        else if (keys.has("crop")) onModeChange("crop")
      }}>
      <ToggleButton id="ratio" aria-label="비율 유지"><Ratio aria-hidden="true" /></ToggleButton>
      <ToggleButton id="free" aria-label="비율 유지하지 않음"><StretchHorizontal aria-hidden="true" /></ToggleButton>
      <ToggleButton id="crop" aria-label="자르기"><Crop aria-hidden="true" /></ToggleButton>
    </ToggleButtonGroup>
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
    <ImageDimensionField dimension="width" placement={placement} mode={mode} draft={widthDraft}
      onDraftChange={setWidthDraft} onCommit={saveDimension} />
    <ImageDimensionField dimension="height" placement={placement} mode={mode} draft={heightDraft}
      onDraftChange={setHeightDraft} onCommit={saveDimension} />
  </section>
}
