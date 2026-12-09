import type { Page } from "playwright"

type EditorScene = { context: CanvasRenderingContext2D; reference: HTMLCanvasElement }

declare global {
  interface Window {
    readEditorScene?: () => EditorScene | undefined
  }
}

export function prepareEditorScene(page: Page) {
  return page.evaluate(() => {
    if (window.readEditorScene) return
    const output = document.createElement("canvas")
    const context = output.getContext("2d", { willReadFrequently: true })
    if (!context) throw new Error("Canvas 2D is unavailable")
    window.readEditorScene = () => {
      const layers = document.querySelectorAll<HTMLCanvasElement>('[role="region"][aria-label="캔버스"] canvas')
      const reference = layers[0]
      if (!reference?.width || !reference.height) return
      if (layers.length === 1) {
        const layer = reference.getContext("2d")
        return layer ? { context: layer, reference } : undefined
      }
      if (output.width !== reference.width) output.width = reference.width
      if (output.height !== reference.height) output.height = reference.height
      context.clearRect(0, 0, output.width, output.height)
      for (const layer of layers) context.drawImage(layer, 0, 0)
      return { context, reference }
    }
  })
}
