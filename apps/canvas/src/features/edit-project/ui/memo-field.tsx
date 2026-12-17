import { Button } from "react-aria-components/Button"
import { TextArea } from "react-aria-components/TextArea"
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react"

import { defaultMemoBackgroundColor, defaultMemoFontSize, type MemoUpdate } from "@/entities/project"
import { deriveSurfaceContrastPalette } from "@/shared/color"
import { OverlayScrollArea } from "@/shared/ui"

import { bindMemoInput } from "../model/memo-input"
import { useMemoInputSession, useMemoUpdates } from "../model/use-memo-session"
import { useSaveMemo } from "../operations"
import { MemoMarkdownMirror } from "./memo-markdown-mirror"

import "./memo-field.css"

type MemoFieldStyle = CSSProperties & {
  "--memo-bg": string
  "--memo-ink": string
}

export type MemoFieldProps = {
  ref?: RefObject<HTMLTextAreaElement | null>
  memoId: string
  fontSize?: number
  backgroundColor?: string
  savedUpdates: readonly MemoUpdate[]
  onClose?: () => void
  autoFocus?: boolean
  surfaceMode?: "canvas" | "detail"
}

export function MemoField({
  ref: element,
  memoId,
  fontSize = defaultMemoFontSize,
  backgroundColor,
  savedUpdates,
  onClose,
  autoFocus,
  surfaceMode = "canvas",
}: MemoFieldProps) {
  const internalRef = useRef<HTMLTextAreaElement | null>(null)
  const textareaRef = element ?? internalRef
  const shouldAutoFocus = autoFocus ?? (surfaceMode === "canvas")
  const { pending, preserve, registerFlush, registerReader, trackClose } = useMemoInputSession()
  const updates = useMemoUpdates(savedUpdates, { only: memoId })
  const save = useSaveMemo()
  const write = useCallback((update: MemoUpdate) => pending.save(update, save), [pending, save])
  const binding = useRef<ReturnType<typeof bindMemoInput> | null>(null)
  const [failed, setFailed] = useState(false)
  const [mirrorText, setMirrorText] = useState("")

  const resolvedBackground = backgroundColor ?? defaultMemoBackgroundColor
  const palette = useMemo(
    () => deriveSurfaceContrastPalette(resolvedBackground),
    [resolvedBackground],
  )

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    const input = bindMemoInput(textarea, memoId, write, setFailed)
    binding.current = input
    const unregisterFlush = registerFlush(memoId, input.flush)
    const unregisterReader = registerReader(memoId, () => textarea.value)
    const syncMirror = () => {
      setMirrorText(textarea.value)
    }
    textarea.addEventListener("input", syncMirror)
    textarea.addEventListener("compositionupdate", syncMirror)
    textarea.addEventListener("compositionend", syncMirror)

    return () => {
      textarea.removeEventListener("input", syncMirror)
      textarea.removeEventListener("compositionupdate", syncMirror)
      textarea.removeEventListener("compositionend", syncMirror)
      unregisterReader()
      unregisterFlush()
      const unsaved = input.unsaved()
      binding.current = null
      trackClose(input.dispose().catch((error: unknown) => {
        if (unsaved !== undefined) preserve(memoId, unsaved)
        throw error
      }))
    }
  }, [memoId, preserve, registerFlush, registerReader, textareaRef, trackClose, write])

  useLayoutEffect(() => {
    binding.current?.merge(updates)
    if (textareaRef.current) {
      setMirrorText(textareaRef.current.value)
    }
  }, [memoId, textareaRef, updates, write])

  useLayoutEffect(() => {
    if (shouldAutoFocus) {
      textareaRef.current?.focus({ preventScroll: true })
    }
  }, [shouldAutoFocus, textareaRef])

  function handleBlur() {
    const active = binding.current
    if (!active) return
    if (active.isComposing()) {
      queueMicrotask(() => {
        const current = binding.current
        if (!current) return
        if (textareaRef.current) {
          setMirrorText(textareaRef.current.value)
        }
        void current.commitComposition()
      })
      return
    }
    void active.persist()
  }

  const fieldStyle: MemoFieldStyle = {
    "--memo-bg": resolvedBackground,
    "--memo-ink": palette.foreground,
  }

  return (
    <div className="editor-memo-field" data-surface-mode={surfaceMode} style={fieldStyle}>
      <OverlayScrollArea
        thumbColor={palette.scrollThumbRest}
        thumbActiveColor={palette.scrollThumbActive}
      >
        <div className="editor-memo-stack">
          <MemoMarkdownMirror
            value={mirrorText}
            fontSize={fontSize}
            syntaxMarkerColor={palette.syntaxMarker}
            codeSurfaceColor={palette.codeSurface}
          />
          <TextArea
            aria-label="메모"
            ref={textareaRef}
            className="editor-memo-textarea"
            style={{ fontSize }}
            onBlur={handleBlur}
            onKeyDown={(event) => {
              if ((event.key === "Escape") && (!event.nativeEvent.isComposing)) onClose?.()
            }}
          />
        </div>
      </OverlayScrollArea>
      {failed && (
        <Button
          className="control-button editor-memo-retry"
          type="button"
          onPress={() => void binding.current?.persist()}
        >
          메모 저장 다시 시도
        </Button>
      )}
    </div>
  )
}
