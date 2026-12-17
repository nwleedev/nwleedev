import { useMemo, useState, type KeyboardEvent } from "react"
import { ColorArea } from "react-aria-components/ColorArea"
import { ColorPicker as AriaColorPicker, parseColor, type Color } from "react-aria-components/ColorPicker"
import { ColorSlider, ColorThumb, SliderTrack } from "react-aria-components/ColorSlider"
import { ColorSwatch, ColorSwatchPicker, ColorSwatchPickerItem } from "react-aria-components/ColorSwatchPicker"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { TextField } from "react-aria-components/TextField"

import { normalizeHexColor } from "@/shared/color"

import "./color-picker.css"

const fallbackHex = "#000000"

type HexEditState = {
  text: string
  invalid: boolean
}

export type ColorPickerProps = {
  value: string
  onChange?: (hex: string) => void
  onChangeEnd?: (hex: string) => void
  presets?: readonly string[]
  areaLabel?: string
  hueLabel?: string
  hexLabel?: string
  presetsLabel?: string
  isDisabled?: boolean
}

function isAchromaticHsb(hsb: Color): boolean {
  return (hsb.getChannelValue("saturation") === 0) || (hsb.getChannelValue("brightness") === 0)
}

function toHsbColor(input: string | Color, fallbackHue?: number): Color {
  if ((typeof input !== "string") && (input.getColorSpace() === "hsb")) {
    return input
  }
  const parsed = typeof input === "string" ? parseColor(input) : input
  const hsb = parsed.toFormat("hsb")
  if (fallbackHue === undefined) return hsb
  return isAchromaticHsb(hsb) ? hsb.withChannelValue("hue", fallbackHue) : hsb
}

function formatHex(color: Color): string {
  return normalizeHexColor(color.toString("hex")) ?? fallbackHex
}

function normalizePresets(presets: readonly string[] | undefined): string[] {
  if (!presets) return []
  const unique: string[] = []
  const seen = new Set<string>()
  for (const preset of presets) {
    const normalized = normalizeHexColor(preset)
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized)
      unique.push(normalized)
    }
  }
  return unique
}

export function ColorPicker({
  value,
  onChange,
  onChangeEnd,
  presets,
  areaLabel = "채도와 명도",
  hueLabel = "색상",
  hexLabel = "HEX",
  presetsLabel = "추천 색상",
  isDisabled = false,
}: ColorPickerProps) {
  const externalHex = normalizeHexColor(value) ?? fallbackHex
  const [prevExternalHex, setPrevExternalHex] = useState(externalHex)
  const [color, setColor] = useState<Color>(() => toHsbColor(externalHex))
  const [hexEdit, setHexEdit] = useState<HexEditState | null>(null)

  if (prevExternalHex !== externalHex) {
    setPrevExternalHex(externalHex)
    if (formatHex(color) !== externalHex) {
      setColor(toHsbColor(externalHex, color.getChannelValue("hue")))
      setHexEdit(null)
    }
  }

  const normalizedPresets = useMemo(() => normalizePresets(presets), [presets])
  const currentHex = formatHex(color)
  const hexText = hexEdit ? hexEdit.text : currentHex
  const hexInvalid = hexEdit ? hexEdit.invalid : false

  function handlePickerChange(nextColor: Color) {
    const nextHsb = toHsbColor(nextColor, color.getChannelValue("hue"))
    const nextHex = formatHex(nextHsb)
    setColor(nextHsb)
    setHexEdit(null)
    onChange?.(nextHex)
  }

  function handlePickerChangeEnd(nextColor: Color) {
    onChangeEnd?.(formatHex(nextColor))
  }

  function handleSwatchChange(nextColor: Color) {
    const nextHsb = toHsbColor(nextColor, color.getChannelValue("hue"))
    const nextHex = formatHex(nextHsb)
    setColor(nextHsb)
    setHexEdit(null)
    onChange?.(nextHex)
    onChangeEnd?.(nextHex)
  }

  function handleHexChange(nextText: string) {
    const normalized = normalizeHexColor(nextText)
    if (normalized) {
      setColor(toHsbColor(normalized, color.getChannelValue("hue")))
      setHexEdit({ text: nextText, invalid: false })
      onChange?.(normalized)
      onChangeEnd?.(normalized)
      return
    }
    setHexEdit({ text: nextText, invalid: true })
  }

  function commitHexText() {
    if (!hexEdit) return
    const normalized = normalizeHexColor(hexEdit.text)
    if (normalized) {
      setHexEdit(null)
      if (formatHex(color) !== normalized) {
        setColor(toHsbColor(normalized, color.getChannelValue("hue")))
        onChange?.(normalized)
        onChangeEnd?.(normalized)
      }
      return
    }
    setHexEdit({ text: hexEdit.text, invalid: true })
  }

  function handleHexKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      commitHexText()
    }
  }

  return (
    <div className="color-picker">
      <AriaColorPicker value={color} onChange={handlePickerChange}>
        <ColorArea
          className="color-picker-area"
          colorSpace="hsb"
          xChannel="saturation"
          yChannel="brightness"
          aria-label={areaLabel}
          isDisabled={isDisabled}
          onChangeEnd={handlePickerChangeEnd}
        >
          <ColorThumb className="color-picker-thumb" />
        </ColorArea>

        <ColorSlider
          className="color-picker-hue"
          colorSpace="hsb"
          channel="hue"
          aria-label={hueLabel}
          isDisabled={isDisabled}
          onChangeEnd={handlePickerChangeEnd}
        >
          <SliderTrack className="color-picker-hue-track">
            <ColorThumb className="color-picker-thumb" />
          </SliderTrack>
        </ColorSlider>
      </AriaColorPicker>

      <TextField
        className="color-picker-hex-field"
        value={hexText}
        onChange={handleHexChange}
        onBlur={commitHexText}
        isInvalid={hexInvalid}
        isDisabled={isDisabled}
      >
        <Label className="color-picker-hex-label">{hexLabel}</Label>
        <Input
          className="color-picker-hex-input"
          spellCheck={false}
          autoComplete="off"
          onKeyDown={handleHexKeyDown}
        />
      </TextField>

      {normalizedPresets.length > 0 && (
        <ColorSwatchPicker
          className="color-picker-swatches"
          aria-label={presetsLabel}
          value={color}
          onChange={handleSwatchChange}
        >
          {normalizedPresets.map((preset) => (
            <ColorSwatchPickerItem
              key={preset}
              className="color-picker-swatch-item"
              color={preset}
              isDisabled={isDisabled}
            >
              <ColorSwatch className="color-picker-swatch" />
            </ColorSwatchPickerItem>
          ))}
        </ColorSwatchPicker>
      )}
    </div>
  )
}
