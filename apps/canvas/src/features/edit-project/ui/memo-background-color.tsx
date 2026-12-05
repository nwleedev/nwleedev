import { ArrowLeft, Check, ChevronRight, CircleAlert } from "lucide-react"
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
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
import { IconButton, observeSheetViewportRef } from "@/shared/ui"

import { useMemoBackgroundSave } from "../model/use-memo-background-save"
import { useMemoBackgroundPlacement } from "./memo-background-layout"
import { restoreColorTrigger, useColorDialogFocus } from "./use-color-dialog-focus"

import "./memo-background-color.css"

type MemoBackgroundColorProps = { memo: Pick<Memo, "id" | "backgroundColor"> }
type ColorDisclosureProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  placement: ReturnType<typeof useMemoBackgroundPlacement>
  children: readonly [trigger: ReactNode, content: ReactNode]
}

const title = "메모 배경색"
const desktopGap = 8
const swatches = [
  { name: "흰색", hex: "#FFFFFF" }, { name: "연회색", hex: "#F1EEE9" }, { name: "연노랑", hex: "#FFF2CD" },
  { name: "연분홍", hex: "#FBE5E8" }, { name: "연파랑", hex: "#E3EDF9" }, { name: "연초록", hex: "#E6F1E5" },
]

function ColorDisclosure({ open, onOpenChange, placement, children: [trigger, content] }: ColorDisclosureProps) {
  if (placement?.sheet) {
    return <>{trigger}{open && createPortal(content, placement.sheet)}</>
  }
  return <DialogTrigger isOpen={open} onOpenChange={onOpenChange}>
    {trigger}
    <Popover ref={observeSheetViewportRef} className="memo-background-color-popover" data-viewport-popover placement="start bottom"
      offset={desktopGap} triggerRef={placement?.anchor}>
      {content}
    </Popover>
  </DialogTrigger>
}

export function MemoBackgroundColor({ memo }: MemoBackgroundColorProps) {
  const placement = useMemoBackgroundPlacement()
  const inSheet = Boolean(placement?.sheet)
  const dialogId = useId()
  const dialogFocus = useColorDialogFocus(inSheet)
  const trigger = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string>()
  const [preview, setPreview] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  const backgroundColor = memo.backgroundColor ?? defaultMemoBackgroundColor
  const { failed, save } = useMemoBackgroundSave(memo.id, backgroundColor)
  const displayedColor = (preview ?? backgroundColor).toUpperCase()

  useLayoutEffect(() => {
    if (open || !restoreFocus.current) return
    restoreFocus.current = false
    if (trigger.current) return restoreColorTrigger(trigger.current)?.unsubscribe
  }, [open])

  function changeOpen(next: boolean) {
    if (next) {
      dialogFocus.clear()
    } else {
      restoreFocus.current = inSheet || dialogFocus.hasMoved()
      setDraft(undefined)
      setPreview(undefined)
      setInvalid(false)
    }
    setOpen(next)
  }

  function handleSheetKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    changeOpen(false)
  }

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
      <ColorDisclosure open={open} onOpenChange={changeOpen} placement={placement}>
        <Button ref={trigger} className="memo-background-color-trigger" type="button" aria-label={title}
          aria-haspopup={inSheet ? "dialog" : undefined} aria-expanded={inSheet ? open : undefined}
          aria-controls={inSheet && open ? dialogId : undefined} onPress={inSheet ? () => changeOpen(true) : undefined}>
          <span className="memo-background-color-label">배경색</span>
          <ColorSwatch color={displayedColor} />
          <span>{displayedColor}</span>
          <ChevronRight aria-hidden="true" />
        </Button>
          <Dialog ref={dialogFocus.bind} className="memo-color-dialog" id={inSheet ? dialogId : undefined} aria-label={title} data-in-sheet={inSheet}
            render={inSheet ? (props) => <section {...props} onKeyDownCapture={handleSheetKeyDown} /> : undefined}>
            <header className="memo-color-heading">
              <IconButton aria-label="메모 배경색 닫기" onPress={() => changeOpen(false)}>
                <ArrowLeft aria-hidden="true" />
              </IconButton>
              <h2>{title}</h2>
            </header>
            <ColorSwatchPicker className="memo-color-swatches" aria-label="배경색 견본" layout="grid"
              value={displayedColor} onChange={(color) => applyColor(color.toString("hex").toUpperCase())}>
              {swatches.map(({ name, hex }) => <ColorSwatchPickerItem key={hex} color={hex} aria-label={name} data-swatch={hex}>
                <ColorSwatch />
                <Check className="memo-color-selected" aria-hidden="true" />
              </ColorSwatchPickerItem>)}
            </ColorSwatchPicker>
            <TextField className="memo-color-field" isInvalid={invalid} value={draft ?? displayedColor} onChange={setDraft}>
              <Label>색 코드</Label>
              <Input className="control-field" placeholder="#RRGGBB" onBlur={commitDraft} onKeyDown={(event) => {
                if (event.key === "Enter") commitDraft()
              }} />
              <div className="memo-color-status">
                <FieldError><CircleAlert aria-hidden="true" />#RRGGBB 형식으로 입력해 주세요.</FieldError>
                {failed && !invalid && <p role="alert">메모 배경색을 저장하지 못했습니다. 색상을 다시 선택해 주세요.</p>}
              </div>
            </TextField>
          </Dialog>
      </ColorDisclosure>
      {failed && !open && <p role="alert">메모 배경색을 저장하지 못했습니다. 색상을 다시 선택해 주세요.</p>}
    </div>
  )
}
