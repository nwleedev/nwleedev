import type { ExportFormat } from "./request"

export function exportRequestFormat(format: ExportFormat, jpgQuality: number): { format: ExportFormat; quality: number } {
  const quality = format === "jpg" ? Math.max(0, Math.min(100, jpgQuality)) / 100 : 1
  return { format, quality }
}
