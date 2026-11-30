import type { PropsWithChildren } from "react"

import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"
import { renderProjectThumbnail } from "./render-project-thumbnail"

async function readCardPreview(id: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const saved = await projects.readDocument(id)
  if (!saved) throw new Error("Project unavailable")
  return renderProjectThumbnail(saved, signal)
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
