import Konva from "konva"

import type { Rect } from "@/entities/project"

import { observePhotoPaint } from "./photo-paint"
import type { Viewport } from "./viewport"

function position(group: Konva.Group | undefined, { x, y, scale }: Viewport) {
  group?.setAttrs({ x, y, scaleX: scale, scaleY: scale })
}

function addSceneLayer(stage: Konva.Stage, view: Viewport) {
  const layer = new Konva.Layer()
  observePhotoPaint(layer)
  const group = new Konva.Group()
  position(group, view)
  layer.add(group)
  stage.add(layer)
  return group
}

export function createSceneLayers(base: Konva.Group) {
  const moved = new Map<Konva.Group, Konva.Node>()
  const baseLayer = base.getLayer()
  const stopObserving = baseLayer && observePhotoPaint(baseLayer)
  let middle: Konva.Group | undefined
  let top: Konva.Group | undefined
  let splitAt: string | undefined

  function clearEmptyLayers() {
    if (top && !top.hasChildren()) {
      top.getLayer()?.destroy()
      top = undefined
    }
    if (middle && !middle.hasChildren()) {
      middle.getLayer()?.destroy()
      middle = undefined
    }
  }

  function arrange(selected: string | undefined, singleLayer: boolean) {
    const stage = base.getStage()
    if (!stage) return
    for (const [slot, object] of moved) {
      if (slot.getStage()) continue
      if (object.getStage()) object.destroy()
      moved.delete(slot)
    }
    const slots = base.getChildren().filter((node) => node instanceof Konva.Group)
    const placement = singleLayer ? undefined : (selected ?? splitAt)
    const splitIndex = slots.findIndex((slot) => slot.getAttr("placementId") === placement)
    const separate = slots.length > 1 && splitIndex >= 0
    splitAt = separate ? placement : undefined
    const view = { x: base.x(), y: base.y(), scale: base.scaleX() }
    const hasBackground = splitIndex > 0
    if (separate) {
      middle ??= addSceneLayer(stage, view)
      if (hasBackground && splitIndex < slots.length - 1) top ??= addSceneLayer(stage, view)
    }
    const active = hasBackground ? middle : undefined
    const foreground = hasBackground ? top : middle

    // React retains the empty outer group and therefore the original child order.
    const next = new Map<Konva.Group, Konva.Node>()
    slots.forEach((slot, index) => {
      const object = slot.getChildren()[0] ?? moved.get(slot)
      if (!object?.getStage()) return
      let target = slot
      if (separate && index === splitIndex && active) target = active
      if (separate && index > splitIndex && foreground) target = foreground
      if (object.getParent() !== target) object.moveTo(target)
      if (target !== slot) next.set(slot, object)
      if (target !== foreground) return
      const order = index - splitIndex - 1
      if (object.getZIndex() !== order) object.setZIndex(order)
    })
    moved.clear()
    for (const [slot, object] of next) moved.set(slot, object)
    clearEmptyLayers()
  }

  function updateView(view: Viewport) {
    position(middle, view)
    position(top, view)
  }

  function dispose() {
    stopObserving?.()
    for (const [slot, object] of moved) {
      if (slot.getStage() && object.getStage()) object.moveTo(slot)
    }
    moved.clear()
    top?.getLayer()?.destroy()
    middle?.getLayer()?.destroy()
  }

  return { arrange, updateView, dispose }
}

export function sceneBounds(stage: Konva.Stage | null): Rect | undefined {
  const scenes = stage?.getLayers().flatMap((layer) => layer.getChildren()) ?? []
  const boxes = scenes.map((scene) => scene.getClientRect({ skipTransform: true, skipStroke: true }))
    .filter(({ width, height }) => width > 0 && height > 0)
  if (!boxes.length) return undefined

  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x, y, width: right - x, height: bottom - y }
}
