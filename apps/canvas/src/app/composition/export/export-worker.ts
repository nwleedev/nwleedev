import type { ExportRequest } from "@/features/export-image"
import { render } from "@/features/export-image/composition"

type ExportWorkerPayload = {
  requestId?: number
  request: ExportRequest
  scale?: number
}

self.addEventListener("message", async ({ data }: MessageEvent<ExportWorkerPayload>) => {
  const { requestId, request, scale } = data
  if (requestId === undefined) {
    try {
      self.postMessage(await render(request, scale))
    } catch {
      self.postMessage(null)
    }
    return
  }

  try {
    const result = await render(request, scale)
    self.postMessage({ ...result, requestId })
  } catch {
    self.postMessage({ requestId, failed: true })
  }
})
