import type Konva from "konva"

import type { Rect } from "@/entities/project"
import type { Subscription } from "@/shared/observe"

import { isOpaqueOriginal } from "./original-opacity"

const coverInset = 2
const registered = new WeakSet<Konva.Image>()
const coveredBy = new WeakMap<Konva.Image, Konva.Layer>()

export function registerPhotoPaint(photo: Konva.Image | null) {
  if (!photo || registered.has(photo)) return
  const scene: (this: Konva.Image, context: Konva.Context, shape: Konva.Shape) => void = photo.getSceneFunc()
  photo.hitFunc(photo.getHitFunc())
  photo.sceneFunc((context, shape) => {
    const layer = coveredBy.get(photo)
    if (!layer || photo.getLayer() !== layer) scene.call(photo, context, shape)
  })
  registered.add(photo)
}

function coversRectangle(photo: Konva.Image): boolean {
  const source = photo.image()
  if (!source || !isOpaqueOriginal(source) || photo.getAbsoluteOpacity() !== 1) return false
  if (photo.cornerRadius() || photo.isCached()) return false
  if (photo.globalCompositeOperation() !== "source-over") return false
  const [scaleX, skewY, skewX, scaleY] = photo.getAbsoluteTransform().getMatrix()
  if (scaleX <= 0 || scaleY <= 0 || skewX !== 0 || skewY !== 0) return false
  for (let parent = photo.getParent(); parent; parent = parent.getParent()) {
    if (parent.clipFunc() || parent.clipWidth() || parent.clipHeight()) return false
  }
  return true
}

function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x + coverInset &&
    inner.y >= outer.y + coverInset &&
    (inner.x + inner.width) <= (outer.x + outer.width - coverInset) &&
    (inner.y + inner.height) <= (outer.y + outer.height - coverInset)
  )
}

export function observePhotoPaint(layer: Konva.Layer): Subscription {
  const covered: Konva.Image[] = []

  function clear() {
    for (const image of covered) coveredBy.delete(image)
    covered.length = 0
  }

  layer.on("beforeDraw.photoPaint", () => {
    clear()
    const photos = layer.find<Konva.Image>("Image")
    if (photos.length < 2) return
    if (photos.some((photo) => photo.globalCompositeOperation() !== "source-over")) return
    const opaqueCovers: Rect[] = []
    for (let index = photos.length - 1; index >= 0; index -= 1) {
      const photo = photos[index]
      if (!photo.isVisible()) continue
      if (registered.has(photo) && opaqueCovers.length > 0) {
        const bounds = photo.getClientRect()
        if (opaqueCovers.some((cover) => contains(cover, bounds))) {
          coveredBy.set(photo, layer)
          covered.push(photo)
          continue
        }
      }
      if (coversRectangle(photo)) {
        opaqueCovers.push(photo.getClientRect({ skipShadow: true, skipStroke: true }))
      }
    }
  })
  layer.on("draw.photoPaint", clear)
  return {
    unsubscribe() {
      layer.off(".photoPaint")
      clear()
    },
  }
}
