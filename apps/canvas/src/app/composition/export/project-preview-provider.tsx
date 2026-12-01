import type { PropsWithChildren } from "react"

import type { RenderedThumbnail } from "@/features/export-image"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"
import { refreshProjectThumbnail } from "./render-project-thumbnail"

async function readCardPreview(id: string, signal: AbortSignal, previous?: RenderedThumbnail) {
  signal.throwIfAborted()
  const saved = await projects.readDocument(id)
  if (!saved) throw new Error("Project unavailable")
  return refreshProjectThumbnail(saved, signal, previous)
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
