import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CircleAlert } from "lucide-react"
import { Radio } from "react-aria-components/RadioGroup"
import { useRef, useState } from "react"

import { defaultMemoFontSize, maximumMemoFontSize, minimumMemoFontSize, type Memo, type MemoSide } from "@/entities/project"
import { NumberInput, RadioChoices, Switch } from "@/shared/ui"

import { MemoBackgroundColor } from "./memo-background-color"
import { useNumericEdit } from "../model/use-numeric-edit"
import { useEditMemo } from "../operations"

import "./memo-attachment.css"

const sides = { top: "위", bottom: "아래", left: "왼쪽", right: "오른쪽" } satisfies Record<MemoSide, string>
const arrows = { top: ArrowUp, bottom: ArrowDown, left: ArrowLeft, right: ArrowRight }
const directions = Object.keys(sides) as MemoSide[]

type MemoAttachmentProps = {
  memo?: Memo
  placementId: string
}

export function MemoAttachment({ memo, placementId }: MemoAttachmentProps) {
  const { setMemoVisibility, updateMemoFontSize, updateMemoSide } = useEditMemo()
  const writing = useRef(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const visibleMemo = memo && !memo.hidden ? memo : undefined
  const { value: fontSize, failed: fontSizeFailed, commit: commitFontSize } = useNumericEdit(
    memo?.fontSize ?? defaultMemoFontSize,
    async (size) => {
      if (visibleMemo) await updateMemoFontSize(visibleMemo.id, size)
    },
  )

  async function commit(operation: () => Promise<void>) {
    if (writing.current) return
    writing.current = true
    setPending(true)
    setFailed(false)
    try {
      await operation()
    } catch {
      setFailed(true)
    } finally {
      writing.current = false
      setPending(false)
    }
  }

  return (
    <div>
      <div className="memo-attachment-settings">
        <Switch isSelected={!!memo && !memo.hidden} isDisabled={pending}
          onChange={(visible) => void commit(() => setMemoVisibility(placementId, visible))}>
          메모 표시
        </Switch>
        {visibleMemo && (
          <RadioChoices label="부착 방향" layout="grid" value={visibleMemo.side} isDisabled={pending}
            onChange={(value) => {
              const side = directions.find((direction) => direction === value)
              if (side) void commit(() => updateMemoSide(visibleMemo.id, side))
            }}>
            {directions.map((side) => {
              const Icon = arrows[side]
              return <Radio key={side} value={side}>
                <Icon aria-hidden="true" />
                {sides[side]}
              </Radio>
            })}
          </RadioChoices>
        )}
        {visibleMemo && <NumberInput label="글자 크기" unit="px" stepControls
          minValue={minimumMemoFontSize} maxValue={maximumMemoFontSize} step={1}
          value={fontSize}
          onChange={(size) => {
            if (size !== fontSize) void commitFontSize(size)
          }} />}
        {visibleMemo && <MemoBackgroundColor key={"background:" + visibleMemo.id} memo={visibleMemo} />}
      </div>
      <div className="editor-size-status">
        {(failed || fontSizeFailed) && <p role="alert"><CircleAlert aria-hidden="true" />메모 설정을 저장하지 못했습니다. 다시 시도해 주세요.</p>}
      </div>
    </div>
  )
}
