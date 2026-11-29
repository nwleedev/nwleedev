import { createContext, useContext } from "react"

export type PreviewImage = { id: string; blob: Blob | null }

type ReadPreview = (id: string, signal: AbortSignal) => Promise<readonly PreviewImage[] | undefined>

export const ReadPreviewContext = createContext<ReadPreview | null>(null)

export function useReadPreview() {
  const read = useContext(ReadPreviewContext)
  if (!read) throw new Error("Project preview requires a reader")
  return read
}
