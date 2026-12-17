import type { ReactNode } from "react"

import { RenderExportContext } from "../model/render-context"
import type { RenderExport } from "../model/request"

export type RenderExportProviderProps = {
  value: RenderExport
  children: ReactNode
}

export function RenderExportProvider({ value, children }: RenderExportProviderProps) {
  return <RenderExportContext value={value}>{children}</RenderExportContext>
}
