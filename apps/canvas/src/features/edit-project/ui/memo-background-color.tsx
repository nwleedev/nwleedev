import { Check, ChevronDown, CircleAlert } from "lucide-react"
import { useState } from "react"
import { Button } from "react-aria-components/Button"
import { ColorSwatch } from "react-aria-components/ColorSwatch"
import { ColorSwatchPicker, ColorSwatchPickerItem } from "react-aria-components/ColorSwatchPicker"
import { Dialog, DialogTrigger } from "react-aria-components/Dialog"
import { FieldError } from "react-aria-components/FieldError"
import { Input } from "react-aria-components/Input"
import { Label } from "react-aria-components/Label"
import { Popover } from "react-aria-components/Popover"
import { TextField } from "react-aria-components/TextField"

import { defaultMemoBackgroundColor, validateMemoBackgroundColor, type Memo } from "@/entities/project"
import { PanelHeading, useMobileLayout } from "@/shared/ui"

import { useMemoBackgroundSave } from "../model/use-memo-background-save"

import "./memo-background-color.css"

type MemoBackgroundColorProps = { memo: Pick<Memo, "id" | "backgroundColor"> }

const swatches = [
  { name: "흰색", hex: "#FFFFFF" }, { name: "연회색", hex: "#F1EEE9" }, { name: "연노랑", hex: "#FFF2CD" },
  { name: "연분홍", hex: "#FBE5E8" }, { name: "연파랑", hex: "#E3EDF9" }, { name: "연초록", hex: "#E6F1E5" },
]

export function MemoBackgroundColor({ memo }: MemoBackgroundColorProps) {
  const mobile = useMobileLayout()
  const [draft, setDraft] = useState<string>()
  const [preview, setPreview] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  const backgroundColor = memo.backgroundColor ?? defaultMemoBackgroundColor
  const { failed, save } = useMemoBackgroundSave(memo.id, backgroundColor)
  const displayedColor = (preview ?? backgroundColor).toUpperCase()

  function applyColor(hex: string) {
    setInvalid(false)
    setDraft(undefined)
    setPreview(hex)
    void save(hex)
  }

  function commitDraft() {
    if (draft === undefined) return
    try {
      validateMemoBackgroundColor(draft)
    } catch {
      setInvalid(true)
      return
    }
    applyColor(draft.toUpperCase())
  }

  return (
    <div className="memo-background-color">
      <span className="memo-background-color-label">메모 배경색</span>
      <DialogTrigger onOpenChange={(open) => {
        if (!open) {
          setDraft(undefined)
          setPreview(undefined)
          setInvalid(false)
        }
      }}>
        <Button className="memo-background-color-trigger" type="button" aria-label="메모 배경색">
          <ColorSwatch color={displayedColor} />
          <span>{displayedColor}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
        <Popover className="memo-background-color-popover" placement={mobile ? "top" : "start"} offset={8}>
          <Dialog aria-label="메모 배경색">
            <PanelHeading title="메모 배경색" close="dialog" />
            <ColorSwatchPicker className="memo-color-swatches" aria-label="배경색 견본" layout="grid"
              value={displayedColor} onChange={(color) => applyColor(color.toString("hex").toUpperCase())}>
              {swatches.map(({ name, hex }) => <ColorSwatchPickerItem key={hex} color={hex} aria-label={name}>
                <ColorSwatch />
                <Check className="memo-color-selected" aria-hidden="true" />
              </ColorSwatchPickerItem>)}
            </ColorSwatchPicker>
            <TextField className="memo-color-field" isInvalid={invalid} value={draft ?? displayedColor} onChange={setDraft}>
              <Label>색상 코드</Label>
              <Input className="control-field" placeholder="#RRGGBB" onBlur={commitDraft} onKeyDown={(event) => {
                if (event.key === "Enter") commitDraft()
              }} />
              <div className="memo-color-status">
                <FieldError><CircleAlert aria-hidden="true" />#RRGGBB 형식으로 입력해 주세요.</FieldError>
              </div>
            </TextField>
          </Dialog>
        </Popover>
      </DialogTrigger>
      {failed && <p role="alert">메모 배경색을 저장하지 못했습니다. 색상을 다시 선택해 주세요.</p>}
    </div>
  )
}
