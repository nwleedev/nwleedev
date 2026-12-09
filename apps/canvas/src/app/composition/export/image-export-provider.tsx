import type { PropsWithChildren } from "react"

import { RenderExportContext } from "@/features/export-image/composition"

import { prepareExport } from "./prepare-export"

export function ImageExportProvider({ children }: PropsWithChildren) {
  return <RenderExportContext value={prepareExport}>{children}</RenderExportContext>
}
