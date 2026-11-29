import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleAlert } from "lucide-react"
import { Radio } from "react-aria-components/RadioGroup"
import { useRef, useState } from "react"

import { defaultMemoFontSize, maximumMemoFontSize, minimumMemoFontSize, type Memo } from "@/entities/project"
import { NumberInput, RadioChoices, Switch } from "@/shared/ui"

import { MemoBackgroundColor } from "./memo-background-color"
import { useEditMemo } from "../operations"

const sides = { top: "위", bottom: "아래", right: "오른쪽", left: "왼쪽" } satisfies Record<Memo["side"], string>
const chevrons = { top: ChevronUp, bottom: ChevronDown, right: ChevronRight, left: ChevronLeft }
const directions = Object.keys(sides) as Memo["side"][]

type MemoAttachmentProps = {
  memo?: Memo
  placementId: string
}

export function MemoAttachment({ memo, placementId }: MemoAttachmentProps) {
  const { setMemoVisibility, updateMemoFontSize, updateMemoSide } = useEditMemo()
  const writing = useRef(false)
  const [pending, setPending] = useState<{ fontSize?: number }>()
  const [failed, setFailed] = useState(false)
  const disabled = pending !== undefined
  const fontSize = pending?.fontSize ?? memo?.fontSize ?? defaultMemoFontSize
  const visibleMemo = memo && !memo.hidden ? memo : undefined

  async function commit(operation: () => Promise<void>, fontSize?: number) {
    if (writing.current) return
    writing.current = true
    setPending({ fontSize })
    setFailed(false)
    try {
      await operation()
    } catch {
      setFailed(true)
    } finally {
      writing.current = false
      setPending(undefined)
    }
  }

  return (
    <div>
      <div className="memo-attachment-settings">
        <Switch isSelected={!!memo && !memo.hidden} isDisabled={disabled}
          onChange={(visible) => void commit(() => setMemoVisibility(placementId, visible))}>
          메모 표시
        </Switch>
        {visibleMemo && (
          <RadioChoices label="부착 방향" layout="grid" value={visibleMemo.side} isDisabled={disabled}
            onChange={(value) => {
              const side = directions.find((direction) => direction === value)
              if (side) void commit(() => updateMemoSide(visibleMemo.id, side))
            }}>
            {directions.map((side) => {
              const Icon = chevrons[side]
              return <Radio key={side} value={side} aria-label={sides[side]}>
                <Icon aria-hidden="true" />
                <Check className="memo-side-check" aria-hidden="true" />
              </Radio>
            })}
          </RadioChoices>
        )}
        {visibleMemo && <NumberInput label="메모 글자 크기" unit="px" stepControls
          minValue={minimumMemoFontSize} maxValue={maximumMemoFontSize} step={1}
          value={fontSize} isDisabled={disabled}
          onChange={(size) => {
            if (size !== fontSize) void commit(() => updateMemoFontSize(visibleMemo.id, size), size)
          }} />}
        {visibleMemo && <MemoBackgroundColor key={"background:" + visibleMemo.id} memo={visibleMemo} />}
      </div>
      <div className="editor-size-status">
        {failed && <p role="alert"><CircleAlert aria-hidden="true" />메모 설정을 저장하지 못했습니다. 다시 시도해 주세요.</p>}
      </div>
    </div>
  )
}
