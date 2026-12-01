import { createContext, useContext } from "react"

import type { Size } from "@/entities/project"
import type { RenderedThumbnail } from "@/features/export-image"

type ReadPreview = (id: string, size: Size, signal: AbortSignal, previous?: RenderedThumbnail) => Promise<RenderedThumbnail | undefined>

export const ReadPreviewContext = createContext<ReadPreview | null>(null)

export function useReadPreview() {
  const read = useContext(ReadPreviewContext)
  if (!read) throw new Error("Project preview requires a reader")
  return read
}
