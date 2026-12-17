import type { Page } from "@playwright/test"
import type { RgbColor } from "./image-assets.ts"

export type CanvasBox = {
  x: number
  y: number
  width: number
  height: number
}

export type CanvasPoint = {
  x: number
  y: number
}

export type ColorProbeOptions = {
  tolerance?: number
  minAlpha?: number
  timeout?: number
}

type NormalizedBounds = {
  leftRatio: number
  topRatio: number
  widthRatio: number
  heightRatio: number
}

const canvasLayerSelector = '[role="region"][aria-label="캔버스"] canvas'
const defaultTolerance = 8
const defaultMinAlpha = 250

export function rectCenter(box: CanvasBox): CanvasPoint {
  return {
    x: box.x + (box.width / 2),
    y: box.y + (box.height / 2),
  }
}

export async function readCanvasBoundingBox(page: Page, timeout?: number): Promise<CanvasBox> {
  const canvas = page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first()
  await canvas.waitFor(timeout === undefined ? { state: "visible" } : { state: "visible", timeout })
  const box = await canvas.boundingBox()
  if (!box) throw new Error("Canvas bounding box is unavailable")
  if (box.width <= 0 || box.height <= 0) throw new Error("Canvas bounding box has zero dimensions")
  return box
}

export async function findCanvasColorBounds(
  page: Page,
  color: RgbColor,
  options?: ColorProbeOptions,
): Promise<CanvasBox> {
  const tolerance = options?.tolerance ?? defaultTolerance
  const minAlpha = options?.minAlpha ?? defaultMinAlpha
  const timeout = options?.timeout

  const canvas = page.getByRole("region", { name: "캔버스", exact: true }).locator("canvas").first()
  await canvas.waitFor(timeout === undefined ? { state: "visible" } : { state: "visible", timeout })

  const handle = await page.waitForFunction(
    ({ selector, rgb, maxDiff, alphaFloor }): NormalizedBounds | null => {
      const layers = document.querySelectorAll<HTMLCanvasElement>(selector)
      const reference = layers[0]
      if (!reference) return null
      const width = reference.width
      const height = reference.height
      if (width === 0 || height === 0) return null

      let context: CanvasRenderingContext2D | null = null
      if (layers.length === 1) {
        context = reference.getContext("2d")
      } else {
        const buffer = document.createElement("canvas")
        buffer.width = width
        buffer.height = height
        const composite = buffer.getContext("2d", { willReadFrequently: true })
        if (composite) {
          for (const layer of layers) {
            if (layer.width > 0 && layer.height > 0) {
              composite.drawImage(layer, 0, 0, width, height)
            }
          }
          context = composite
        }
      }
      if (!context) return null

      const { data } = context.getImageData(0, 0, width, height)
      let left = width
      let right = -1
      let top = height
      let bottom = -1

      for (let y = 0; y < height; y++) {
        const rowOffset = y * width
        for (let x = 0; x < width; x++) {
          const offset = (rowOffset + x) * 4
          if (Math.abs(data[offset] - rgb[0]) > maxDiff) continue
          if (Math.abs(data[offset + 1] - rgb[1]) > maxDiff) continue
          if (Math.abs(data[offset + 2] - rgb[2]) > maxDiff) continue
          if (data[offset + 3] < alphaFloor) continue
          if (x < left) left = x
          if (x > right) right = x
          if (y < top) top = y
          if (y > bottom) bottom = y
        }
      }

      if (right < left || bottom < top) return null
      const matchedWidth = (right - left) + 1
      const matchedHeight = (bottom - top) + 1
      return {
        leftRatio: left / width,
        topRatio: top / height,
        widthRatio: matchedWidth / width,
        heightRatio: matchedHeight / height,
      }
    },
    { selector: canvasLayerSelector, rgb: color, maxDiff: tolerance, alphaFloor: minAlpha },
    timeout === undefined ? undefined : { timeout },
  )

  let ratio: NormalizedBounds | null = null
  try {
    ratio = await handle.jsonValue()
  } finally {
    await handle.dispose()
  }

  if (!ratio) throw new Error("Canvas color bounds were not found")
  const box = await readCanvasBoundingBox(page, timeout)
  return {
    x: box.x + (ratio.leftRatio * box.width),
    y: box.y + (ratio.topRatio * box.height),
    width: ratio.widthRatio * box.width,
    height: ratio.heightRatio * box.height,
  }
}

export async function findCanvasColorCenter(
  page: Page,
  color: RgbColor,
  options?: ColorProbeOptions,
): Promise<CanvasPoint> {
  const bounds = await findCanvasColorBounds(page, color, options)
  return rectCenter(bounds)
}

export async function hasCanvasColor(
  page: Page,
  color: RgbColor,
  options?: { tolerance?: number; minAlpha?: number },
): Promise<boolean> {
  const tolerance = options?.tolerance ?? defaultTolerance
  const minAlpha = options?.minAlpha ?? defaultMinAlpha

  return page.evaluate(
    ({ selector, rgb, maxDiff, alphaFloor }): boolean => {
      const layers = document.querySelectorAll<HTMLCanvasElement>(selector)
      const reference = layers[0]
      if (!reference) return false
      const width = reference.width
      const height = reference.height
      if (width === 0 || height === 0) return false

      let context: CanvasRenderingContext2D | null = null
      if (layers.length === 1) {
        context = reference.getContext("2d")
      } else {
        const buffer = document.createElement("canvas")
        buffer.width = width
        buffer.height = height
        const composite = buffer.getContext("2d", { willReadFrequently: true })
        if (composite) {
          for (const layer of layers) {
            if (layer.width > 0 && layer.height > 0) {
              composite.drawImage(layer, 0, 0, width, height)
            }
          }
          context = composite
        }
      }
      if (!context) return false

      const { data } = context.getImageData(0, 0, width, height)
      for (let offset = 0; offset < data.length; offset += 4) {
        if (Math.abs(data[offset] - rgb[0]) > maxDiff) continue
        if (Math.abs(data[offset + 1] - rgb[1]) > maxDiff) continue
        if (Math.abs(data[offset + 2] - rgb[2]) > maxDiff) continue
        if (data[offset + 3] < alphaFloor) continue
        return true
      }
      return false
    },
    { selector: canvasLayerSelector, rgb: color, maxDiff: tolerance, alphaFloor: minAlpha },
  )
}

export async function readCanvasPixelAt(
  page: Page,
  point: CanvasPoint,
): Promise<readonly [number, number, number, number]> {
  const box = await readCanvasBoundingBox(page)
  const ratioX = (point.x - box.x) / box.width
  const ratioY = (point.y - box.y) / box.height

  return page.evaluate(
    ({ selector, normalizedX, normalizedY }): readonly [number, number, number, number] => {
      const layers = document.querySelectorAll<HTMLCanvasElement>(selector)
      const reference = layers[0]
      if (!reference) throw new Error("Canvas element is unavailable")
      const width = reference.width
      const height = reference.height
      if (width === 0 || height === 0) throw new Error("Canvas backing store has zero dimensions")

      let context: CanvasRenderingContext2D | null = null
      if (layers.length === 1) {
        context = reference.getContext("2d")
      } else {
        const buffer = document.createElement("canvas")
        buffer.width = width
        buffer.height = height
        const composite = buffer.getContext("2d", { willReadFrequently: true })
        if (composite) {
          for (const layer of layers) {
            if (layer.width > 0 && layer.height > 0) {
              composite.drawImage(layer, 0, 0, width, height)
            }
          }
          context = composite
        }
      }
      if (!context) throw new Error("Canvas 2D context is unavailable")

      const pixelX = Math.round(normalizedX * (width - 1))
      const pixelY = Math.round(normalizedY * (height - 1))
      const pixel = context.getImageData(pixelX, pixelY, 1, 1).data
      return [pixel[0], pixel[1], pixel[2], pixel[3]]
    },
    { selector: canvasLayerSelector, normalizedX: ratioX, normalizedY: ratioY },
  )
}
