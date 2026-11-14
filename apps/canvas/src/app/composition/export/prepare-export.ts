import type { ExportRequest, ExportResult, RenderExport } from "@/features/export-image"

import { requestWorker } from "../request-worker"
import ExportWorker from "./export-worker?worker&inline"

function decode(value: unknown): ExportResult | undefined {
  if (!value || typeof value !== "object") return undefined
  if (!("clippedMemo" in value) || typeof value.clippedMemo !== "boolean") return undefined
  if (!("blob" in value) || !(value.blob instanceof Blob)) return undefined
  const previewBlob = "previewBlob" in value && value.previewBlob instanceof Blob ? value.previewBlob : undefined
  return { blob: value.blob, previewBlob, clippedMemo: value.clippedMemo }
}

export const prepareExport: RenderExport = (request, signal) =>
  requestWorker(() => new ExportWorker(), { request }, decode, signal)

export function prepareThumbnail(request: ExportRequest, scale: number, signal: AbortSignal) {
  return requestWorker(() => new ExportWorker(), { request, scale }, decode, signal)
}
