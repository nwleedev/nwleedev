import type Konva from "konva"

import type { Rect } from "@/entities/project"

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

function coversRectangle(photo: Konva.Image) {
  const source = photo.image()
  if (!source || !isOpaqueOriginal(source) || photo.getAbsoluteOpacity() !== 1) return false
  if (photo.cornerRadius() || photo.cropWidth() || photo.cropHeight() || photo.isCached()) return false
  const [scaleX, skewY, skewX, scaleY] = photo.getAbsoluteTransform().getMatrix()
  if (scaleX <= 0 || scaleY <= 0 || skewX !== 0 || skewY !== 0) return false
  for (let parent = photo.getParent(); parent; parent = parent.getParent()) {
    if (parent.clipFunc() || parent.clipWidth() || parent.clipHeight()) return false
  }
  return true
}

function contains(outer: Rect, inner: Rect) {
  return inner.x >= outer.x + coverInset && inner.y >= outer.y + coverInset &&
    (inner.x + inner.width) <= (outer.x + outer.width - coverInset) &&
    (inner.y + inner.height) <= (outer.y + outer.height - coverInset)
}

export function observePhotoPaint(layer: Konva.Layer) {
  const covered: Konva.Image[] = []

  function clear() {
    for (const image of covered) coveredBy.delete(image)
    covered.length = 0
  }

  layer.on("beforeDraw.photoPaint", () => {
    clear()
    const photos = layer.find<Konva.Image>("Image")
    const front = photos.at(-1)
    if (photos.length < 2 || !front || !front.isVisible() || !coversRectangle(front)) return
    // 자르기 가이드는 뒤에서 합성되므로 가이드가 있는 레이어는 사진을 모두 그린다.
    if (photos.some((photo) => photo.globalCompositeOperation() !== "source-over")) return
    const cover = front.getClientRect({ skipShadow: true, skipStroke: true })
    for (let index = photos.length - 2; index >= 0; index--) {
      const photo = photos[index]
      if (!registered.has(photo) || !photo.isVisible()) continue
      if (!contains(cover, photo.getClientRect())) continue
      coveredBy.set(photo, layer)
      covered.push(photo)
    }
  })
  layer.on("draw.photoPaint", clear)
  return () => {
    layer.off(".photoPaint")
    clear()
  }
}
