import type { PropsWithChildren } from "react"

import { exportImages, requestBounds } from "@/features/export-image"
import { ReadPreviewContext } from "@/widgets/project-preview/composition"

import { projects } from "../storage/browser-projects"
import { prepareThumbnail } from "./prepare-export"

const cardPreviewSize = 320

async function readCardPreview(id: string, signal: AbortSignal) {
  const saved = await projects.readDocument(id)
  if (!saved) return undefined
  const images = exportImages(saved, { includeMemos: false })
  const bounds = requestBounds(images, 0)
  if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) return undefined

  const scale = Math.min(1, cardPreviewSize / Math.max(bounds.width, bounds.height))
  const theme = getComputedStyle(document.documentElement)
  const { blob } = await prepareThumbnail({
    bounds,
    images,
    format: "png",
    quality: 1,
    ink: theme.getPropertyValue("--text").trim(),
    paper: theme.getPropertyValue("--surface").trim(),
  }, scale, signal)
  return blob
}

export function ProjectPreviewProvider({ children }: PropsWithChildren) {
  return <ReadPreviewContext value={readCardPreview}>{children}</ReadPreviewContext>
}
