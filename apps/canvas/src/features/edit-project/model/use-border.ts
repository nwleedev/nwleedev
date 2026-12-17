import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react"

import type { BorderStyle } from "@/entities/project"
import { normalizeHexColor } from "@/shared/color"

import { clampBorderWidth, validateBorderWidthInput } from "./border-validation"

const enabledSaveFailureMessage = "테두리 설정을 저장하지 못했습니다. 다시 시도해 주세요."
const widthSaveFailureMessage = "테두리 굵기를 저장하지 못했습니다. 다시 입력해 주세요."
const colorSaveFailureMessage = "테두리 색상을 저장하지 못했습니다. 다시 선택해 주세요."

type BorderDraft = {
  value: BorderStyle
  token: number
  preview: boolean
}

export type UseBorderResult = {
  enabled: boolean
  width: number
  widthInput: string
  color: string
  error: string | undefined
  widthInvalid: boolean
  toggleEnabled: (nextEnabled: boolean) => Promise<void>
  changeWidth: (raw: string) => void
  commitWidth: (raw?: string) => Promise<void>
  previewColor: (hex: string) => void
  commitColor: (hex: string) => Promise<void>
}

function sameBorder(first: BorderStyle, second: BorderStyle): boolean {
  if (first.enabled !== second.enabled) return false
  if (first.width !== second.width) return false
  return first.color === second.color
}

export function useBorder(
  border: BorderStyle,
  onChange: (next: BorderStyle) => Promise<void> | void,
): UseBorderResult {
  const savedEnabled = border.enabled
  const savedWidth = clampBorderWidth(border.width)
  const savedColor = normalizeHexColor(border.color) ?? border.color.toUpperCase()
  const saved = useMemo<BorderStyle>(
    () => ({ enabled: savedEnabled, width: savedWidth, color: savedColor }),
    [savedEnabled, savedWidth, savedColor],
  )

  const [prevSaved, setPrevSaved] = useState<BorderStyle>(saved)
  const [draft, setDraft] = useState<BorderDraft | undefined>(undefined)
  const [pendingToken, setPendingToken] = useState<number | undefined>(undefined)
  const [saveError, setSaveError] = useState<string | undefined>(undefined)
  const [widthDraft, setWidthDraft] = useState<string | undefined>(undefined)
  const [widthError, setWidthError] = useState<string | undefined>(undefined)

  const latestTokenRef = useRef(0)
  const latestBorderRef = useRef<BorderStyle>(saved)
  const savedRef = useRef<BorderStyle>(saved)
  const widthDraftRef = useRef<string | undefined>(undefined)
  const onChangeRef = useRef(onChange)

  const hasPendingToken = pendingToken !== undefined
  const pending = hasPendingToken && (draft?.token === pendingToken)
  const isPreview = draft?.preview === true
  const shouldClearDraft = (!pending) && (!isPreview)

  if (!sameBorder(prevSaved, saved)) {
    setPrevSaved(saved)
    if (shouldClearDraft) {
      setDraft(undefined)
    }
  }

  useLayoutEffect(() => {
    savedRef.current = saved
    onChangeRef.current = onChange
    if ((!pending) && (draft === undefined)) {
      latestBorderRef.current = saved
    }
  }, [saved, onChange, pending, draft])

  const persist = useCallback(async (next: BorderStyle, failureMessage: string) => {
    const token = latestTokenRef.current + 1
    latestTokenRef.current = token
    latestBorderRef.current = next
    setDraft({ value: next, token, preview: false })
    setPendingToken(token)
    setSaveError(undefined)

    try {
      await onChangeRef.current(next)
    } catch {
      if (token === latestTokenRef.current) {
        latestBorderRef.current = savedRef.current
        setPendingToken(undefined)
        setDraft(undefined)
        setSaveError(failureMessage)
      }
      return
    }

    if (token === latestTokenRef.current) {
      setPendingToken(undefined)
      if (sameBorder(next, savedRef.current)) {
        setDraft(undefined)
      }
    }
  }, [])

  const toggleEnabled = useCallback(async (nextEnabled: boolean) => {
    if (!nextEnabled) {
      widthDraftRef.current = undefined
      setWidthDraft(undefined)
      setWidthError(undefined)
    }
    const next: BorderStyle = {
      ...latestBorderRef.current,
      enabled: nextEnabled,
    }
    await persist(next, enabledSaveFailureMessage)
  }, [persist])

  const changeWidth = useCallback((raw: string) => {
    widthDraftRef.current = raw
    setWidthDraft(raw)
    setSaveError(undefined)
    const validation = validateBorderWidthInput(raw)
    setWidthError(validation.valid ? undefined : validation.message)
  }, [])

  const commitWidth = useCallback(async (raw?: string) => {
    const source = raw ?? widthDraftRef.current
    if (source === undefined) return
    widthDraftRef.current = undefined
    setWidthDraft(undefined)

    const validation = validateBorderWidthInput(source)
    if (validation.valid && (validation.clamped !== undefined)) {
      setWidthError(undefined)
      setSaveError(undefined)
      if (validation.clamped !== latestBorderRef.current.width) {
        const next: BorderStyle = {
          ...latestBorderRef.current,
          width: validation.clamped,
        }
        await persist(next, widthSaveFailureMessage)
      }
      return
    }

    setWidthError(validation.message)
    if (validation.clamped !== undefined) {
      const clampedWidth = clampBorderWidth(validation.clamped)
      if (clampedWidth !== latestBorderRef.current.width) {
        const next: BorderStyle = {
          ...latestBorderRef.current,
          width: clampedWidth,
        }
        await persist(next, widthSaveFailureMessage)
      }
    }
  }, [persist])

  const previewColor = useCallback((hex: string) => {
    const normalized = normalizeHexColor(hex)
    if (!normalized) return
    const token = latestTokenRef.current + 1
    latestTokenRef.current = token
    const next: BorderStyle = {
      ...latestBorderRef.current,
      color: normalized,
    }
    latestBorderRef.current = next
    setDraft({ value: next, token, preview: true })
    setPendingToken(undefined)
    setSaveError(undefined)
  }, [])

  const commitColor = useCallback(async (hex: string) => {
    const normalized = normalizeHexColor(hex)
    if (!normalized) return
    const next: BorderStyle = {
      ...latestBorderRef.current,
      color: normalized,
    }
    await persist(next, colorSaveFailureMessage)
  }, [persist])

  const active = draft ? draft.value : saved
  const error = saveError ?? widthError

  return {
    enabled: active.enabled,
    width: active.width,
    widthInput: widthDraft ?? String(active.width),
    color: active.color,
    error,
    widthInvalid: Boolean(widthError),
    toggleEnabled,
    changeWidth,
    commitWidth,
    previewColor,
    commitColor,
  }
}
