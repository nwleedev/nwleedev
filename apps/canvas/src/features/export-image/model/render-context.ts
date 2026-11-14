import { createContext, useContext } from "react"

import type { RenderExport } from "./request"

export const RenderExportContext = createContext<RenderExport | null>(null)

export function useRenderExport() {
  const render = useContext(RenderExportContext)
  if (!render) throw new Error("Image export requires a render provider")
  return render
}
