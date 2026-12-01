import { useContext, useId, useRef, useState } from "react"
import { Input } from "react-aria-components/Input"
import { Radio, RadioGroup } from "react-aria-components/RadioGroup"
import { TextField } from "react-aria-components/TextField"
import { Tooltip, TooltipTrigger, TooltipTriggerStateContext } from "react-aria-components/Tooltip"
import { Crop, Lock, LockOpen, RotateCcw, type LucideIcon } from "lucide-react"

import { resizePlacementAtWidth, type Asset, type Placement, type PlacementGeometry, type PlacementResizeMode } from "@/entities/project"
import { IconButton, PercentSlider, UnitField } from "@/shared/ui"

import { FieldError } from "./field-error"
import "./image-size.css"

const fullScale = 100
const minimumWidth = 1
const defaultMaximumRatio = 250
const ratioStep = 0.01
const maximumFractionDigits = 2
const dimensions = new Intl.NumberFormat("ko-KR", { maximumFractionDigits })
const dimensionInput = new Intl.NumberFormat("ko-KR", { maximumFractionDigits, useGrouping: false })
const resizeOptions = [
  { mode: "ratio", label: "비율 유지", Icon: Lock },
  { mode: "free", label: "비율 유지하지 않음", Icon: LockOpen },
  { mode: "crop", label: "자르기", Icon: Crop },
] as const

type ImageSizeProps = {
  original: Asset
  placement: Placement
  mode: PlacementResizeMode
  save: (id: string, change: PlacementGeometry) => Promise<number | false>
  onModeChange: (mode: PlacementResizeMode) => void
}

type Dimension = "width" | "height"

type ResizeOptionProps = { mode: PlacementResizeMode; label: string; Icon: LucideIcon }

function ResizeOption({ mode, label, Icon }: ResizeOptionProps) {
  const anchor = useRef<HTMLLabelElement>(null)
  const tooltip = useContext(TooltipTriggerStateContext)

  return <>
    <Radio ref={anchor} value={mode} aria-label={label}
      onHoverStart={() => tooltip?.open()}
      onHoverEnd={() => tooltip?.close()}
      onFocus={({ target }) => {
        if (target.matches(":focus-visible")) tooltip?.open(true)
      }}
      onBlur={() => tooltip?.close(true)}
      onPressStart={() => tooltip?.close(true)}>
      <Icon aria-hidden="true" />
    </Radio>
    <Tooltip className="control-tooltip" triggerRef={anchor}>{label}</Tooltip>
  </>
}

type ImageDimensionFieldProps = {
  dimension: Dimension
  placement: Placement
  mode: PlacementResizeMode
  draft: string | undefined
  errorId?: string
  onDraftChange: (value: string) => void
  onCommit: (dimension: Dimension, input: HTMLInputElement) => void
}

function dimensionDisplaySize(size: number, mode: PlacementResizeMode) {
  if (mode !== "crop" || Number(dimensionInput.format(size)) <= size) return size
  const precision = 10 ** maximumFractionDigits
  return Math.floor(size * precision) / precision
}

function ImageDimensionField({ dimension, placement, mode, draft, errorId, onDraftChange, onCommit }: ImageDimensionFieldProps) {
  const label = dimension === "width" ? "이미지 너비 (px)" : "이미지 높이 (px)"
  const caption = dimension === "width" ? "너비" : "높이"
  const size = placement[dimension]
  const display = size < minimumWidth ? String(size) : dimensionInput.format(dimensionDisplaySize(size, mode))
  function commit(input: HTMLInputElement) {
    if (draft !== undefined || input.validity.badInput) onCommit(dimension, input)
  }

  return <TextField className="image-dimension" aria-label={label} value={draft ?? display} onChange={onDraftChange}>
    <span aria-hidden="true">{caption}</span>
    <UnitField unit="px" framed>
      <Input className="control-field" type="number" min={minimumWidth} max={mode === "crop" ? size : undefined} step="any"
        aria-invalid={errorId ? true : undefined} aria-describedby={errorId}
        onBlur={({ currentTarget }) => commit(currentTarget)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          const input = event.currentTarget
          if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) {
            onCommit(dimension, input)
            return
          }
          if (draft === undefined) onCommit(dimension, input)
          input.blur()
        }} />
    </UnitField>
  </TextField>
}

export function ImageSize({ original, placement, mode, save, onModeChange }: ImageSizeProps) {
  const [widthDraft, setWidthDraft] = useState<string>()
  const [heightDraft, setHeightDraft] = useState<string>()
  const [draft, setDraft] = useState<number>()
  const [invalidDimensions, setInvalidDimensions] = useState<Partial<Record<Dimension, boolean>>>({})
  const errorId = useId()
  const errorMessage = mode === "crop" ? "1px 이상, 현재 치수 이하로 입력해 주세요." : "1px 이상의 값을 입력해 주세요."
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
    const draftValue = dimension === "width" ? widthDraft : heightDraft
    const setDraftValue = dimension === "width" ? setWidthDraft : setHeightDraft
    if (!input.validity.valid || !Number.isFinite(value)) {
      setInvalidDimensions((current) => ({ ...current, [dimension]: true }))
      setDraftValue(undefined)
      return
    }
    setInvalidDimensions((current) => current[dimension] ? { ...current, [dimension]: false } : current)
    if (draftValue === undefined || value === placement[dimension]) {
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
  const shownWidth = dimensions.format(dimensionDisplaySize(size.width, mode))
  const shownHeight = dimensions.format(dimensionDisplaySize(size.height, mode))

  return <section className="editor-image-width" aria-label="이미지 크기">
    <h3>배치</h3>
    <RadioGroup className="image-mode" aria-label="이미지 편집 모드" orientation="horizontal" value={mode}
      onChange={(value) => {
        const option = resizeOptions.find(({ mode }) => mode === value)
        if (option) onModeChange(option.mode)
      }}>
      <span aria-hidden="true">편집 모드</span>
      <div className="editor-image-modes">
        {resizeOptions.map(({ mode, label, Icon }) => (
          <TooltipTrigger key={mode}>
            <ResizeOption mode={mode} label={label} Icon={Icon} />
          </TooltipTrigger>
        ))}
      </div>
    </RadioGroup>
    <div className="editor-size-fields">
      <ImageDimensionField dimension="width" placement={placement} mode={mode} draft={widthDraft}
        errorId={invalidDimensions.width ? errorId : undefined} onDraftChange={setWidthDraft} onCommit={saveDimension} />
      <ImageDimensionField dimension="height" placement={placement} mode={mode} draft={heightDraft}
        errorId={invalidDimensions.height ? errorId : undefined} onDraftChange={setHeightDraft} onCommit={saveDimension} />
      <FieldError id={errorId} message={errorMessage} visible={Boolean(invalidDimensions.width || invalidDimensions.height)} />
    </div>
    <PercentSlider isDisabled={mode === "crop"} label="배치 비율" value={Math.max(minimum, draft ?? percent)} minValue={minimum} maxValue={Math.max(defaultMaximumRatio, Math.ceil(percent / fullScale) * fullScale + fullScale)}
      step={ratioStep} formatValue={(value) => `${dimensions.format(value)}%`}
      onChange={setDraft} onChangeEnd={(value) => {
        const result = saveWidth(widthAtRatio(value))
        if (result) void result.finally(() => setDraft(undefined))
        else setDraft(undefined)
      }}>
      <IconButton className="editor-image-reset" type="button" aria-label="원본 크기로 되돌리기"
        isDisabled={!placement.crop && placement.width === original.originalWidth && placement.height === original.originalHeight}
        onPress={() => void save(placement.id, { kind: "restore", size: { width: original.originalWidth, height: original.originalHeight } })}>
        <RotateCcw aria-hidden="true" />
      </IconButton>
    </PercentSlider>
    <div className="editor-image-dimensions">
      <span>현재 {shownWidth} × {shownHeight} px</span>
      <span aria-hidden="true">/</span>
      <span>원본 {dimensions.format(original.originalWidth)} × {dimensions.format(original.originalHeight)} px</span>
    </div>
  </section>
}
