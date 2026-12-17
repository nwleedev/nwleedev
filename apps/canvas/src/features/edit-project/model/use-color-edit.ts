import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

import { normalizeHexColor } from "@/shared/color"

export type UseColorEditOptions = {
  savedColor: string
  onSave: (hex: string) => Promise<number | undefined | void>
  onPreview?: (hex: string | undefined) => void
}

export type UseColorEditResult = {
  color: string
  failed: boolean
  pending: boolean
  previewColor: (hex: string) => void
  commitColor: (hex: string) => Promise<void>
  resetDraft: () => void
}

type ColorDraft = {
  hex: string
  token: number
  preview: boolean
}

export function useColorEdit({ savedColor, onSave, onPreview }: UseColorEditOptions): UseColorEditResult {
  const normalizedSaved = normalizeHexColor(savedColor) ?? savedColor.toUpperCase()
  const [prevSaved, setPrevSaved] = useState(normalizedSaved)
  const [draft, setDraft] = useState<ColorDraft | undefined>(undefined)
  const [pendingToken, setPendingToken] = useState<number | undefined>(undefined)
  const [failedToken, setFailedToken] = useState<number | undefined>(undefined)
  const latestTokenRef = useRef(0)
  const savedRef = useRef(normalizedSaved)
  const onSaveRef = useRef(onSave)
  const onPreviewRef = useRef(onPreview)

  const hasPendingToken = pendingToken !== undefined
  const pending = hasPendingToken && (draft?.token === pendingToken)
  const isPreview = draft?.preview === true
  const isFailed = (draft !== undefined) && (failedToken === draft.token)
  const shouldPreserveDraft = (pending || isPreview) || isFailed

  if (prevSaved !== normalizedSaved) {
    setPrevSaved(normalizedSaved)
    if (!shouldPreserveDraft) {
      setDraft(undefined)
    }
  }

  useLayoutEffect(() => {
    savedRef.current = normalizedSaved
    onSaveRef.current = onSave
    onPreviewRef.current = onPreview
  }, [normalizedSaved, onSave, onPreview])

  useEffect(() => () => {
    onPreviewRef.current?.(undefined)
  }, [])

  const color = draft ? draft.hex : normalizedSaved
  const failed = isFailed

  const previewColor = useCallback((hex: string) => {
    const normalized = normalizeHexColor(hex)
    if (!normalized) return
    const token = latestTokenRef.current + 1
    latestTokenRef.current = token
    setDraft({ hex: normalized, token, preview: true })
    setPendingToken(undefined)
    setFailedToken(undefined)
    onPreviewRef.current?.(normalized)
  }, [])

  const commitColor = useCallback(async (hex: string) => {
    const normalized = normalizeHexColor(hex)
    if (!normalized) return
    const token = latestTokenRef.current + 1
    latestTokenRef.current = token
    setDraft({ hex: normalized, token, preview: false })
    setPendingToken(token)
    setFailedToken(undefined)

    try {
      await onSaveRef.current(normalized)
      if (token === latestTokenRef.current) {
        setPendingToken(undefined)
        onPreviewRef.current?.(undefined)
        if (savedRef.current === normalized) {
          setDraft(undefined)
        }
      }
    } catch {
      if (token === latestTokenRef.current) {
        setPendingToken(undefined)
        setFailedToken(token)
        onPreviewRef.current?.(undefined)
      }
    }
  }, [])

  const resetDraft = useCallback(() => {
    latestTokenRef.current += 1
    setDraft(undefined)
    setPendingToken(undefined)
    setFailedToken(undefined)
    onPreviewRef.current?.(undefined)
  }, [])

  return { color, failed, pending, previewColor, commitColor, resetDraft }
}
