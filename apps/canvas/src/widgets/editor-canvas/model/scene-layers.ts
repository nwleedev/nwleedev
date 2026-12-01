import Konva from "konva"

import type { Rect } from "@/entities/project"

import type { Viewport } from "./viewport"

function position(group: Konva.Group | undefined, { x, y, scale }: Viewport) {
  group?.setAttrs({ x, y, scaleX: scale, scaleY: scale })
}

function addSceneLayer(stage: Konva.Stage, view: Viewport) {
  const layer = new Konva.Layer()
  const group = new Konva.Group()
  position(group, view)
  layer.add(group)
  stage.add(layer)
  return group
}

export function createSceneLayers(base: Konva.Group) {
  const moved = new Map<Konva.Container, Konva.Node>()
  let active: Konva.Group | undefined
  let foreground: Konva.Group | undefined

  function clearEmptyLayers() {
    if (foreground && !foreground.hasChildren()) {
      foreground.getLayer()?.destroy()
      foreground = undefined
    }
    if (active && !active.hasChildren()) {
      active.getLayer()?.destroy()
      active = undefined
    }
  }

  function arrange(selected: string | undefined) {
    const stage = base.getStage()
    if (!stage) return
    const slots = base.getChildren().filter((node) => node instanceof Konva.Group)
    const selectedIndex = slots.findIndex((slot) => slot.getAttr("placementId") === selected)
    const separate = slots.length > 1 && selectedIndex >= 0
    const view = { x: base.x(), y: base.y(), scale: base.scaleX() }
    if (separate) {
      active ??= addSceneLayer(stage, view)
      if (selectedIndex < slots.length - 1) foreground ??= addSceneLayer(stage, view)
    }

    // React retains the empty outer group and therefore the original child order.
    const next = new Map<Konva.Container, Konva.Node>()
    slots.forEach((slot, index) => {
      const object = slot.getChildren()[0] ?? moved.get(slot)
      if (!object?.getStage()) return
      let target = slot
      if (separate && index === selectedIndex && active) target = active
      if (separate && index > selectedIndex && foreground) target = foreground
      if (object.getParent() !== target) object.moveTo(target)
      if (target !== slot) next.set(slot, object)
      if (target !== foreground) return
      const order = index - selectedIndex - 1
      if (object.getZIndex() !== order) object.setZIndex(order)
    })
    moved.clear()
    for (const [slot, object] of next) moved.set(slot, object)
    clearEmptyLayers()
  }

  function updateView(view: Viewport) {
    position(active, view)
    position(foreground, view)
  }

  function dispose() {
    for (const [slot, object] of moved) {
      if (slot.getStage() && object.getStage()) object.moveTo(slot)
    }
    moved.clear()
    foreground?.getLayer()?.destroy()
    active?.getLayer()?.destroy()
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
