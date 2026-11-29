import { useRef, useState } from "react"
import { Button } from "react-aria-components/Button"
import { ColorArea } from "react-aria-components/ColorArea"
import { ColorField } from "react-aria-components/ColorField"
import { ColorSlider } from "react-aria-components/ColorSlider"
import { ColorPicker, parseColor, type Color } from "react-aria-components/ColorPicker"
import { ColorSwatch } from "react-aria-components/ColorSwatch"
import { ColorThumb } from "react-aria-components/ColorThumb"
import { Dialog, DialogTrigger } from "react-aria-components/Dialog"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { Popover } from "react-aria-components/Popover"
import { SliderThumb, SliderTrack } from "react-aria-components/Slider"

import { defaultMemoBackgroundColor, type Memo } from "@/entities/project"

import { useEditMemo } from "../operations"

import "./memo-background-color.css"

type MemoBackgroundColorProps = { memo: Pick<Memo, "id" | "backgroundColor"> }

function hexColor(color: Color) {
  return color.toString("hex").toUpperCase()
}

export function MemoBackgroundColor({ memo }: MemoBackgroundColorProps) {
  const { updateMemoBackgroundColor } = useEditMemo()
  const [draftColor, setDraftColor] = useState<Color>()
  const [failed, setFailed] = useState(false)
  const latestColor = useRef<string | undefined>(undefined)
  const backgroundColor = memo.backgroundColor ?? defaultMemoBackgroundColor
  const pickerColor = draftColor ?? parseColor(backgroundColor)
  const displayedColor = hexColor(pickerColor)

  function showColor(color: Color | null) {
    if (color) setDraftColor(color)
  }

  function commitColor(color: Color | null) {
    if (!color) return
    const value = hexColor(color)
    setDraftColor(color)
    setFailed(false)
    if (value === latestColor.current) return
    if (value === backgroundColor.toUpperCase() && latestColor.current === undefined) return

    latestColor.current = value
    void updateMemoBackgroundColor(memo.id, value).then(
      () => {
        if (latestColor.current !== value) return
        latestColor.current = undefined
      },
      () => {
        if (latestColor.current !== value) return
        latestColor.current = undefined
        setFailed(true)
      },
    )
  }

  return (
    <div className="memo-background-color">
      <span className="memo-background-color-label">메모 배경색</span>
      <DialogTrigger onOpenChange={(open) => {
        if (!open) setDraftColor(undefined)
      }}>
        <Button className="memo-background-color-trigger" type="button" aria-label="메모 배경색">
          <ColorSwatch color={displayedColor} />
          <span>{displayedColor}</span>
        </Button>
        <Popover className="memo-background-color-popover" placement="bottom start" offset={8}>
          <Dialog aria-label="메모 배경색">
            <ColorPicker value={pickerColor} onChange={showColor}>
              <ColorArea className="memo-color-area" aria-label="메모 배경색 명도와 채도"
                colorSpace="hsb" xChannel="saturation" yChannel="brightness" onChangeEnd={commitColor}>
                <ColorThumb className="memo-color-thumb" />
              </ColorArea>
              <div className="memo-color-controls">
                <ColorSlider className="memo-color-slider" channel="hue" colorSpace="hsb" onChangeEnd={commitColor}>
                  <Label>색조</Label>
                  <SliderTrack className="memo-color-slider-track">
                    <SliderThumb className="memo-color-slider-thumb" />
                  </SliderTrack>
                </ColorSlider>
                <ColorField className="memo-color-field" onChange={commitColor}>
                  <Label>색상 코드</Label>
                  <Input className="control-field" />
                </ColorField>
              </div>
            </ColorPicker>
          </Dialog>
        </Popover>
      </DialogTrigger>
      {failed && <p role="alert">메모 배경색을 저장하지 못했습니다. 색상을 다시 선택해 주세요.</p>}
    </div>
  )
}
