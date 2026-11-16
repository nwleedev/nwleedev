import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react"
import { Radio } from "react-aria-components/RadioGroup"
import { useState } from "react"

import { defaultMemoFontSize, maximumMemoFontSize, minimumMemoFontSize, type Memo } from "@/entities/project"
import { NumberInput, RadioChoices, Switch } from "@/shared/ui"

import { useEditMemo } from "../operations"

const sides = { top: "위", bottom: "아래", right: "오른쪽", left: "왼쪽" } satisfies Record<Memo["side"], string>
const chevrons = { top: ChevronUp, bottom: ChevronDown, right: ChevronRight, left: ChevronLeft }
const directions = Object.keys(sides) as Memo["side"][]

type Props = {
  memo?: Memo
  placementId: string
}

export function MemoAttachment({ memo, placementId }: Props) {
  const { setMemoVisibility, updateMemoFontSize, updateMemoSide } = useEditMemo()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function commit(operation: () => Promise<void>) {
    setPending(true)
    setFailed(false)
    try {
      await operation()
    } catch {
      setFailed(true)
    } finally {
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
        {memo && <NumberInput label="메모 글자 크기" unit="px"
          minValue={minimumMemoFontSize} maxValue={maximumMemoFontSize} step={1}
          value={memo.fontSize ?? defaultMemoFontSize} isDisabled={pending}
          onChange={(size) => void commit(() => updateMemoFontSize(memo.id, size))} />}
        {memo && (
          <RadioChoices label="부착 방향" layout="grid" value={memo.side} isDisabled={pending}
            onChange={(value) => {
              const side = directions.find((direction) => direction === value)
              if (side) void commit(() => updateMemoSide(memo.id, side))
            }}>
            {directions.map((side) => {
              const Icon = chevrons[side]
              return <Radio key={side} value={side} aria-label={sides[side]}>
                <Icon aria-hidden="true" />
              </Radio>
            })}
          </RadioChoices>
        )}
      </div>
      {failed && <p role="alert">메모 설정을 저장하지 못했습니다. 다시 시도해 주세요.</p>}
    </div>
  )
}
