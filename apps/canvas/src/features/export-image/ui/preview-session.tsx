import { createContext, useRef, type ReactNode, type RefObject } from "react"

export type PreviewPosition = { contentKey: string; x: number; y: number }

type PreviewSessionValue = {
  contentKey: string
  zoom: number
  setZoom: (zoom: number) => void
  position: RefObject<PreviewPosition | null>
}

export const PreviewSession = createContext<PreviewSessionValue | null>(null)

type PreviewSessionProviderProps = Omit<PreviewSessionValue, "position"> & { children: ReactNode }

export function PreviewSessionProvider({ contentKey, zoom, setZoom, children }: PreviewSessionProviderProps) {
  const position = useRef<PreviewPosition>(null)
  return <PreviewSession value={{ contentKey, zoom, setZoom, position }}>{children}</PreviewSession>
}
