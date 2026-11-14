import { Button } from "react-aria-components/Button"
import { Label } from "react-aria-components/Label"
import { Radio, RadioGroup } from "react-aria-components/RadioGroup"
import { Switch } from "react-aria-components/Switch"
import { useState } from "react"

import type { Memo } from "@/entities/project"

import { useEditMemo } from "@/features/edit-project"

const sides = { top: "위", bottom: "아래", right: "오른쪽", left: "왼쪽" } satisfies Record<Memo["side"], string>
const chevrons = {
  top: "m6 15 6-6 6 6",
  bottom: "m6 9 6 6 6-6",
  right: "m9 6 6 6-6 6",
  left: "m15 6-6 6 6 6",
} satisfies Record<Memo["side"], string>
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
          <Switch className="memo-visibility" isSelected={!memo.hidden} isDisabled={pending}
            onChange={(visible) => void commit(() => updateMemoVisibility(memo.id, !visible))}>
            메모 표시
            <span className="memo-visibility-track" aria-hidden="true" />
          </Switch>
          <RadioGroup className="memo-directions" orientation="horizontal" value={memo.side} isDisabled={pending}
            onChange={(value) => {
              const side = directions.find((direction) => direction === value)
              if (side) void commit(() => updateMemoSide(memo.id, side))
            }}>
            <Label>부착 방향</Label>
            <div className="memo-direction-options">
              {directions.map((side) => <Radio key={side} value={side} aria-label={sides[side]}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={chevrons[side]} /></svg>
              </Radio>)}
            </div>
          </RadioGroup>
        </div>
      ) : (
        <Button className="control-button" type="button" isDisabled={pending} onPress={() => void commit(() => addMemo(placementId))}>메모 추가</Button>
      )}
      {failed && <p role="alert">메모 설정을 저장하지 못했습니다. 다시 시도해 주세요.</p>}
    </div>
  )
}
