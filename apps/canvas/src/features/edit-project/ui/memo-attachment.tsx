import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react"
import { Button } from "react-aria-components/Button"
import { Radio } from "react-aria-components/RadioGroup"
import { useState } from "react"

import type { Memo } from "@/entities/project"
import { RadioChoices, Switch } from "@/shared/ui"

import { useEditMemo } from "../operations"

const sides = { top: "위", bottom: "아래", right: "오른쪽", left: "왼쪽" } satisfies Record<Memo["side"], string>
const chevrons = { top: ChevronUp, bottom: ChevronDown, right: ChevronRight, left: ChevronLeft }
const directions = Object.keys(sides) as Memo["side"][]

type Props = {
  memo?: Memo
  placementId: string
}

export function MemoAttachment({ memo, placementId }: Props) {
  const { addMemo, updateMemoSide, updateMemoVisibility } = useEditMemo()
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
      {memo ? (
        <div className="memo-attachment-settings">
          <Switch isSelected={!memo.hidden} isDisabled={pending}
            onChange={(visible) => void commit(() => updateMemoVisibility(memo.id, !visible))}>
            메모 표시
          </Switch>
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
        </div>
      ) : (
        <Button className="control-button" type="button" isDisabled={pending} onPress={() => void commit(() => addMemo(placementId))}>메모 추가</Button>
      )}
      {failed && <p role="alert">메모 설정을 저장하지 못했습니다. 다시 시도해 주세요.</p>}
    </div>
  )
}
