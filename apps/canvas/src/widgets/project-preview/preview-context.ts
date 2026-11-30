import { createContext, useContext } from "react"

type ReadPreview = (id: string, signal: AbortSignal) => Promise<Blob | undefined>

export const ReadPreviewContext = createContext<ReadPreview | null>(null)

export function useReadPreview() {
  const read = useContext(ReadPreviewContext)
  if (!read) throw new Error("Project preview requires a reader")
  return read
}
