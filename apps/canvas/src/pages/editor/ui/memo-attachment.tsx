import { Button } from "react-aria-components/Button"
import { useState } from "react"

import type { Memo } from "@/entities/project"

import { useEditMemo } from "@/features/edit-project"
import { Choice } from "@/shared/ui"

const sides = { top: "위", right: "오른쪽", bottom: "아래", left: "왼쪽" } satisfies Record<Memo["side"], string>

type Props = {
  memo?: Memo
  placementId: string
}

export function MemoAttachment({ memo, placementId }: Props) {
  const { addMemo, updateMemoSide } = useEditMemo()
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
        <Choice label="메모 부착 방향" value={memo.side} options={sides} isDisabled={pending}
          onChange={(side) => void commit(() => updateMemoSide(memo.id, side))} />
      ) : (
        <Button className="control-button" type="button" isDisabled={pending} onPress={() => void commit(() => addMemo(placementId))}>메모 추가</Button>
      )}
      {failed && <p role="alert">메모 부착 정보를 저장하지 못했습니다.</p>}
    </div>
  )
}
