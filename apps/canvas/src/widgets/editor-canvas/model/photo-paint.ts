import type Konva from "konva"

import type { Rect } from "@/entities/project"
import type { Subscription } from "@/shared/observe"

import { isOpaqueOriginal } from "./original-opacity"

type LayerRegistry = {
  photos: Set<Konva.Image>
  onInvalidate: Set<() => void>
}

type PhotoEntry = {
  photo: Konva.Image
  id: number
  ancestors: Konva.Node[]
  indexPath: number[]
}

const coverInset = 2
const wrappedScene = new WeakSet<Konva.Image>()
const coveredBy = new WeakMap<Konva.Image, Konva.Layer>()
const activeCleanup = new WeakMap<Konva.Image, () => void>()
const registryByLayer = new WeakMap<Konva.Layer, LayerRegistry>()
const photoIds = new WeakMap<Konva.Image, number>()
let nextPhotoId = 1

function readPhotoId(photo: Konva.Image): number {
  const existing = photoIds.get(photo)
  if (existing !== undefined) return existing
  const assigned = nextPhotoId
  nextPhotoId += 1
  photoIds.set(photo, assigned)
  return assigned
}

function getLayerRegistry(layer: Konva.Layer): LayerRegistry {
  let registry = registryByLayer.get(layer)
  if (!registry) {
    registry = {
      photos: new Set(),
      onInvalidate: new Set(),
    }
    registryByLayer.set(layer, registry)
  }
  return registry
}

function invalidateRegistry(registry: LayerRegistry): void {
  for (const listener of registry.onInvalidate) {
    listener()
  }
}

export function registerPhotoPaint(photo: Konva.Image | null): (() => void) | undefined {
  if (!photo) return undefined
  activeCleanup.get(photo)?.()

  if (!wrappedScene.has(photo)) {
    const scene: (this: Konva.Image, context: Konva.Context, shape: Konva.Shape) => void = photo.getSceneFunc()
    photo.hitFunc(photo.getHitFunc())
    photo.sceneFunc((context, shape) => {
      const layer = coveredBy.get(photo)
      if (!layer || (photo.getLayer() !== layer)) scene.call(photo, context, shape)
    })
    wrappedScene.add(photo)
  }

  const layer = photo.getLayer()
  const registry = layer ? getLayerRegistry(layer) : undefined
  if (registry) {
    registry.photos.add(photo)
    invalidateRegistry(registry)
  }

  let active = true
  const unregister = () => {
    if (!active) return
    active = false
    photo.off("destroy.photoPaint", unregister)
    if (activeCleanup.get(photo) === unregister) {
      activeCleanup.delete(photo)
    }
    coveredBy.delete(photo)
    if (registry) {
      registry.photos.delete(photo)
      invalidateRegistry(registry)
    }
  }

  activeCleanup.set(photo, unregister)
  photo.on("destroy.photoPaint", unregister)
  return unregister
}

function hasClip(node: Konva.Container): boolean {
  const hasClipBox = Boolean(node.clipWidth()) || Boolean(node.clipHeight())
  return Boolean(node.clipFunc()) || hasClipBox
}

function hasAncestorClip(photo: Konva.Image): boolean {
  for (let parent = photo.getParent(); parent; parent = parent.getParent()) {
    if (hasClip(parent)) return true
  }
  return false
}

function coversRectangle(photo: Konva.Image): boolean {
  const source = photo.image()
  if (!source || !isOpaqueOriginal(source)) return false
  if (photo.getAbsoluteOpacity() !== 1) return false
  if (photo.cornerRadius() || photo.isCached()) return false
  if (photo.globalCompositeOperation() !== "source-over") return false
  const [scaleX, skewY, skewX, scaleY] = photo.getAbsoluteTransform().getMatrix()
  const positiveScale = (scaleX > 0) && (scaleY > 0)
  const unskewed = (skewX === 0) && (skewY === 0)
  if (!positiveScale || !unskewed) return false
  return !hasAncestorClip(photo)
}

function contains(outer: Rect, inner: Rect): boolean {
  const insideLeft = inner.x >= (outer.x + coverInset)
  const insideTop = inner.y >= (outer.y + coverInset)
  const insideRight = (inner.x + inner.width) <= ((outer.x + outer.width) - coverInset)
  const insideBottom = (inner.y + inner.height) <= ((outer.y + outer.height) - coverInset)
  return (insideLeft && insideTop) && (insideRight && insideBottom)
}

function collectPhotoEntries(layer: Konva.Layer, registry: LayerRegistry): PhotoEntry[] {
  const entries: PhotoEntry[] = []
  for (const photo of registry.photos) {
    if (photo.getLayer() !== layer) {
      registry.photos.delete(photo)
      coveredBy.delete(photo)
      continue
    }
    const reversedAncestors: Konva.Node[] = []
    const reversedPath: number[] = []
    let cursor: Konva.Node | null = photo
    while (cursor && (cursor !== layer)) {
      reversedPath.push(cursor.index)
      const parent = cursor.getParent()
      if (!parent) break
      reversedAncestors.push(parent)
      cursor = parent
    }
    if (cursor !== layer) continue
    reversedAncestors.reverse()
    reversedPath.reverse()
    entries.push({
      photo,
      id: readPhotoId(photo),
      ancestors: reversedAncestors,
      indexPath: reversedPath,
    })
  }
  return entries
}

function findCommonRootDepth(entries: readonly PhotoEntry[]): number {
  const firstAncestors = entries[0].ancestors
  let commonDepth = firstAncestors.length - 1
  for (let index = 1; index < entries.length; index += 1) {
    const candidate = entries[index].ancestors
    const limit = Math.min(commonDepth, candidate.length - 1)
    let matched = 0
    while ((matched <= limit) && (firstAncestors[matched] === candidate[matched])) {
      matched += 1
    }
    commonDepth = matched - 1
    if (commonDepth === 0) return 0
  }
  return commonDepth
}

function compareIndexPaths(left: readonly number[], right: readonly number[]): number {
  const length = Math.min(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const diff = left[index] - right[index]
    if (diff !== 0) return diff
  }
  return left.length - right.length
}

function formatNodeTransform(node: Konva.Node): string {
  return [
    node.x(),
    node.y(),
    node.scaleX(),
    node.scaleY(),
    node.rotation(),
    node.skewX(),
    node.skewY(),
    node.offsetX(),
    node.offsetY(),
  ].join(",")
}

function formatCornerRadius(photo: Konva.Image): string {
  const radius = photo.cornerRadius()
  if (Array.isArray(radius)) return radius.join(",")
  return String(radius ?? 0)
}

function formatPhotoSignature(entry: PhotoEntry, commonDepth: number): string {
  const { photo, id, ancestors, indexPath } = entry
  const source = photo.image()
  const opaqueState = !source ? 0 : (isOpaqueOriginal(source) ? 2 : 1)
  const stroke = photo.hasStroke() ? photo.strokeWidth() : 0
  const shadow = photo.hasShadow()
    ? `${photo.shadowBlur()},${photo.shadowOffsetX()},${photo.shadowOffsetY()}`
    : "0"
  const ancestorParts: string[] = []
  for (let depth = commonDepth + 1; depth < ancestors.length; depth += 1) {
    ancestorParts.push(formatNodeTransform(ancestors[depth]))
  }
  return [
    id,
    indexPath.join("."),
    photo.isVisible() ? 1 : 0,
    photo.getAbsoluteOpacity(),
    photo.globalCompositeOperation(),
    opaqueState,
    photo.isCached() ? 1 : 0,
    formatCornerRadius(photo),
    hasAncestorClip(photo) ? 1 : 0,
    stroke,
    shadow,
    photo.width(),
    photo.height(),
    formatNodeTransform(photo),
    ancestorParts.join(";"),
  ].join(":")
}

function buildOcclusionSignature(entries: readonly PhotoEntry[], commonDepth: number): string {
  const commonRoot = entries[0].ancestors[commonDepth]
  const [m0, m1, m2, m3] = commonRoot.getAbsoluteTransform().getMatrix()
  const parts = new Array<string>(entries.length + 1)
  parts[0] = `${m0},${m1},${m2},${m3}`
  for (let index = 0; index < entries.length; index += 1) {
    parts[index + 1] = formatPhotoSignature(entries[index], commonDepth)
  }
  return parts.join("|")
}

export function observePhotoPaint(layer: Konva.Layer): Subscription {
  const registry = getLayerRegistry(layer)
  const activeCovered: Konva.Image[] = []
  let cachedSignature: string | undefined
  let cachedCovered: Konva.Image[] = []

  function clearActiveCovered(): void {
    for (const image of activeCovered) coveredBy.delete(image)
    activeCovered.length = 0
  }

  function clearCache(): void {
    cachedSignature = undefined
    cachedCovered = []
  }

  registry.onInvalidate.add(clearCache)

  layer.on("beforeDraw.photoPaint", () => {
    clearActiveCovered()
    if (registry.photos.size < 2) {
      clearCache()
      return
    }
    const entries = collectPhotoEntries(layer, registry)
    if (entries.length < 2) {
      clearCache()
      return
    }
    const commonDepth = findCommonRootDepth(entries)
    const signature = buildOcclusionSignature(entries, commonDepth)
    if (signature === cachedSignature) {
      for (const photo of cachedCovered) {
        coveredBy.set(photo, layer)
        activeCovered.push(photo)
      }
      return
    }

    entries.sort((left, right) => compareIndexPaths(left.indexPath, right.indexPath))
    const nextCovered: Konva.Image[] = []
    const hasCustomComposite = entries.some(
      (entry) => entry.photo.globalCompositeOperation() !== "source-over",
    )
    if (!hasCustomComposite) {
      const opaqueCovers: Rect[] = []
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        const photo = entries[index].photo
        if (!photo.isVisible()) continue
        if (opaqueCovers.length > 0) {
          const bounds = photo.getClientRect()
          if (opaqueCovers.some((cover) => contains(cover, bounds))) {
            coveredBy.set(photo, layer)
            activeCovered.push(photo)
            nextCovered.push(photo)
            continue
          }
        }
        if (coversRectangle(photo)) {
          opaqueCovers.push(photo.getClientRect({ skipShadow: true, skipStroke: true }))
        }
      }
    }
    cachedSignature = signature
    cachedCovered = nextCovered
  })
  layer.on("draw.photoPaint", clearActiveCovered)

  return {
    unsubscribe() {
      registry.onInvalidate.delete(clearCache)
      layer.off(".photoPaint")
      clearActiveCovered()
      clearCache()
    },
  }
}
