import { useCallback, useRef, useState } from "react"

import { normalizeHexColor } from "@/shared/color"

export type UseColorEditOptions = {
  savedColor: string
  onSave: (hex: string) => Promise<void>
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
  baseSaved: string
  hex: string
  token: number
}

export function useColorEdit({ savedColor, onSave }: UseColorEditOptions): UseColorEditResult {
  const normalizedSaved = normalizeHexColor(savedColor) ?? savedColor.toUpperCase()
  const [draft, setDraft] = useState<ColorDraft | undefined>(undefined)
  const [pendingToken, setPendingToken] = useState<number | undefined>(undefined)
  const [failedToken, setFailedToken] = useState<number | undefined>(undefined)
  const latestTokenRef = useRef(0)

  const pending = (pendingToken !== undefined) && (draft !== undefined) && (draft.token === pendingToken)
  const hasMatchingDraft = (draft !== undefined) && (pending || (draft.baseSaved === normalizedSaved))
  const activeDraft = hasMatchingDraft ? draft : undefined
  const color = activeDraft ? activeDraft.hex : normalizedSaved
  const failed = (activeDraft !== undefined) && (failedToken === activeDraft.token)

  const previewColor = useCallback((hex: string) => {
    const normalized = normalizeHexColor(hex)
    if (!normalized) return
    const token = latestTokenRef.current + 1
    latestTokenRef.current = token
    setDraft({ baseSaved: normalizedSaved, hex: normalized, token })
    setPendingToken(undefined)
    setFailedToken(undefined)
  }, [normalizedSaved])

  const commitColor = useCallback(async (hex: string) => {
    const normalized = normalizeHexColor(hex)
    if (!normalized) return
    const token = latestTokenRef.current + 1
    latestTokenRef.current = token
    setDraft({ baseSaved: normalizedSaved, hex: normalized, token })
    setPendingToken(token)
    setFailedToken(undefined)

    try {
      await onSave(normalized)
      if (token === latestTokenRef.current) {
        setPendingToken(undefined)
        setDraft(undefined)
      }
    } catch {
      if (token === latestTokenRef.current) {
        setPendingToken(undefined)
        setFailedToken(token)
      }
    }
  }, [normalizedSaved, onSave])

  const resetDraft = useCallback(() => {
    latestTokenRef.current += 1
    setDraft(undefined)
    setPendingToken(undefined)
    setFailedToken(undefined)
  }, [])

  return { color, failed, pending, previewColor, commitColor, resetDraft }
}
