import type { PropsWithChildren } from "react"

import { exportImages, requestBounds } from "@/features/export-image"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"
import { prepareThumbnail } from "./prepare-export"

const cardPreviewSize = 320

async function readCardPreview(id: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const saved = await projects.readDocument(id)
  if (!saved) return undefined
  signal.throwIfAborted()
  const images = exportImages(saved, { includeMemos: false }).reverse()
  const theme = getComputedStyle(document.documentElement)
  const previews = []

  for (const image of images) {
    signal.throwIfAborted()
    const bounds = requestBounds([image], 0)
    if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) continue

    const scale = Math.min(1, cardPreviewSize / Math.max(bounds.width, bounds.height))
    const { blob } = await prepareThumbnail({
      bounds,
      images: [image],
      format: "png",
      quality: 1,
      ink: theme.getPropertyValue("--text").trim(),
      paper: theme.getPropertyValue("--surface").trim(),
    }, scale, signal)
    previews.push({ id: image.id, blob })
  }

  return previews
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
