import { TextArea } from "react-aria-components/TextArea"
import { Button } from "react-aria-components/Button"
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react"

import { defaultMemoFontSize, memoInk, type MemoUpdate } from "@/entities/project"

import { useSaveMemo } from "../operations"

import { useMemoInputSession, useMemoUpdates } from "../model/use-memo-session"
import { bindMemoInput } from "../model/memo-input"

import "./memo-field.css"

type MemoFieldProps = {
  ref: RefObject<HTMLTextAreaElement | null>
  memoId: string
  fontSize?: number
  backgroundColor?: string
  savedUpdates: readonly MemoUpdate[]
  onClose: () => void
}

export function MemoField({ ref: element, memoId, fontSize = defaultMemoFontSize, backgroundColor, savedUpdates, onClose }: MemoFieldProps) {
  const { pending, preserve, registerFlush, trackClose } = useMemoInputSession()
  const updates = useMemoUpdates(savedUpdates, { only: memoId })
  const save = useSaveMemo()
  const write = useCallback((update: MemoUpdate) => pending.save(update, save), [pending, save])
  const binding = useRef<ReturnType<typeof bindMemoInput> | null>(null)
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    if (!element.current) return
    const input = bindMemoInput(element.current, memoId, write, setFailed)
    binding.current = input
    const unregister = registerFlush(memoId, input.flush)
    return () => {
      unregister()
      const unsaved = input.unsaved()
      binding.current = null
      trackClose(input.dispose().catch((error: unknown) => {
        if (unsaved !== undefined) preserve(memoId, unsaved)
        throw error
      }))
    }
  }, [element, memoId, preserve, registerFlush, trackClose, write])

  useLayoutEffect(() => {
    binding.current?.merge(updates)
  }, [memoId, write, updates])

  useLayoutEffect(() => {
    const input = element.current
    if (!input) return
    const preferredInk = getComputedStyle(input).getPropertyValue("--text").trim()
    input.style.color = memoInk(backgroundColor, preferredInk)
  }, [element, backgroundColor])

  useLayoutEffect(() => {
    element.current?.focus({ preventScroll: true })
  }, [element])

  return (
    <div className="editor-memo-field">
      <TextArea aria-label="메모" ref={element} style={{ fontSize }}
        onBlur={() => void binding.current?.persist()}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.nativeEvent.isComposing) onClose()
        }} />
      {failed && <Button className="control-button" type="button" onPress={() => void binding.current?.persist()}>메모 저장 다시 시도</Button>}
    </div>
  )
}
