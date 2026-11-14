import type { ExportRequest } from "@/features/export-image"

import { render } from "@/features/export-image/composition"

self.addEventListener("message", async ({ data }: MessageEvent<{ request: ExportRequest; scale?: number }>) => {
  try {
    self.postMessage(await render(data.request, data.scale))
  } catch {
    self.postMessage(null)
  }
}, { once: true })
