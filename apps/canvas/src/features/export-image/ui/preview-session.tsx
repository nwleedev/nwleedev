import { createContext, useRef, type ReactNode, type RefObject } from "react"

import type { PreviewFocus } from "./use-preview-focus"

export type PreviewPosition = { contentKey: string; x: number; y: number }

type PreviewSessionValue = {
  contentKey: string
  zoom: number
  setZoom: (zoom: number) => void
  position: RefObject<PreviewPosition | null>
  focus: RefObject<PreviewFocus | null>
}

export const PreviewSession = createContext<PreviewSessionValue | null>(null)

type PreviewSessionProviderProps = Omit<PreviewSessionValue, "position" | "focus"> & { children: ReactNode }

export function PreviewSessionProvider({ contentKey, zoom, setZoom, children }: PreviewSessionProviderProps) {
  const position = useRef<PreviewPosition>(null)
  const focus = useRef<PreviewFocus>(null)
  return <PreviewSession value={{ contentKey, zoom, setZoom, position, focus }}>{children}</PreviewSession>
}
