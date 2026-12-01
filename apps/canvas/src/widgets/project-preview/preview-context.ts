import { createContext, useContext } from "react"

import type { RenderedThumbnail } from "@/features/export-image"

type ReadPreview = (id: string, signal: AbortSignal, previous?: RenderedThumbnail) => Promise<RenderedThumbnail | undefined>

export const ReadPreviewContext = createContext<ReadPreview | null>(null)

export function useReadPreview() {
  const read = useContext(ReadPreviewContext)
  if (!read) throw new Error("Project preview requires a reader")
  return read
}
