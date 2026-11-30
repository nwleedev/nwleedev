import { createContext } from "react"

type PreviewSessionValue = {
  contentKey: string
  zoom: number
  setZoom: (zoom: number) => void
}

export const PreviewSession = createContext<PreviewSessionValue | null>(null)
