import { useCallback, useSyncExternalStore } from "react"
import type Konva from "konva"

import type { Rect, Size } from "@/entities/project"
import type { Subscription } from "@/shared/observe"

import { initialViewport, type Point, type Viewport } from "./viewport"

export type CameraStore = {
  get: () => Viewport
  getEffectiveView: () => Viewport
  set: (next: Viewport) => void
  update: (updater: (current: Viewport) => Viewport) => void
  setViewportOffset: (yOffset: number) => void
  subscribe: (listener: (view: Viewport) => void) => Subscription
  bindLayerRoot: (node: Konva.Group | null) => Subscription
  bindOverlaySync: (callback: (view: Viewport) => void) => Subscription
  getZoomLabel: () => string
  subscribeZoomLabel: (listener: () => void) => () => void
  getScale: () => number
  subscribeScale: (listener: () => void) => Subscription
  screenToWorld: (point: Point) => Point
  worldToScreen: (point: Point) => Point
  visibleWorldRect: (stageSize: Size) => Rect
}

export function formatZoomLabel(scale: number): string {
  const percentage = scale * 100
  if (percentage < 0.1) return "<0.1%"
  if (percentage < 10) return `${percentage.toFixed(1)}%`
  return `${Math.round(percentage)}%`
}

function applyLayerRoot(node: Konva.Group, view: Viewport): void {
  node.position({ x: view.x, y: view.y })
  node.scale({ x: view.scale, y: view.scale })
}

export function createCameraStore(initial: Viewport = initialViewport): CameraStore {
  let current: Viewport = { x: initial.x, y: initial.y, scale: initial.scale }
  let viewportYOffset = 0
  let zoomLabel = formatZoomLabel(current.scale)
  let frameId: number | undefined

  const listeners = new Set<(view: Viewport) => void>()
  const layerRoots = new Set<Konva.Group>()
  const overlayCallbacks = new Set<(view: Viewport) => void>()
  const zoomLabelListeners = new Set<() => void>()
  const scaleListeners = new Set<() => void>()

  function effectiveView(): Viewport {
    return viewportYOffset === 0 ? current : { x: current.x, y: current.y + viewportYOffset, scale: current.scale }
  }

  function flush(): void {
    frameId = undefined
    const view = effectiveView()
    const layers = new Set<Konva.Layer>()
    for (const node of layerRoots) {
      applyLayerRoot(node, view)
      const layer = node.getLayer()
      if (layer) layers.add(layer)
    }
    for (const layer of layers) {
      layer.batchDraw()
    }
    for (const callback of overlayCallbacks) {
      callback(view)
    }
    for (const listener of listeners) {
      listener(view)
    }
  }

  function scheduleFlush(): void {
    if (frameId !== undefined) return
    if (typeof requestAnimationFrame === "function") {
      frameId = requestAnimationFrame(flush)
      return
    }
    flush()
  }

  function set(next: Viewport): void {
    const samePosition = (next.x === current.x) && (next.y === current.y)
    if (samePosition && (next.scale === current.scale)) {
      return
    }
    const previousScale = current.scale
    current = { x: next.x, y: next.y, scale: next.scale }
    if (current.scale !== previousScale) {
      for (const listener of scaleListeners) {
        listener()
      }
      const nextZoomLabel = formatZoomLabel(current.scale)
      if (nextZoomLabel !== zoomLabel) {
        zoomLabel = nextZoomLabel
        for (const listener of zoomLabelListeners) {
          listener()
        }
      }
    }
    scheduleFlush()
  }

  return {
    get() {
      return current
    },
    getEffectiveView() {
      return effectiveView()
    },
    set,
    update(updater) {
      set(updater(current))
    },
    setViewportOffset(yOffset) {
      if (viewportYOffset === yOffset) return
      viewportYOffset = yOffset
      const view = effectiveView()
      const layers = new Set<Konva.Layer>()
      for (const node of layerRoots) {
        applyLayerRoot(node, view)
        const layer = node.getLayer()
        if (layer) layers.add(layer)
      }
      for (const layer of layers) {
        layer.draw()
      }
      for (const callback of overlayCallbacks) {
        callback(view)
      }
      for (const listener of listeners) {
        listener(view)
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return {
        unsubscribe() {
          listeners.delete(listener)
        },
      }
    },
    bindLayerRoot(node) {
      if (!node) {
        return {
          unsubscribe() {},
        }
      }
      layerRoots.add(node)
      applyLayerRoot(node, effectiveView())
      node.getLayer()?.batchDraw()
      return {
        unsubscribe() {
          layerRoots.delete(node)
        },
      }
    },
    bindOverlaySync(callback) {
      overlayCallbacks.add(callback)
      callback(effectiveView())
      return {
        unsubscribe() {
          overlayCallbacks.delete(callback)
        },
      }
    },
    getZoomLabel() {
      return zoomLabel
    },
    subscribeZoomLabel(listener) {
      zoomLabelListeners.add(listener)
      return () => {
        zoomLabelListeners.delete(listener)
      }
    },
    getScale() {
      return current.scale
    },
    subscribeScale(listener) {
      scaleListeners.add(listener)
      return {
        unsubscribe() {
          scaleListeners.delete(listener)
        },
      }
    },
    screenToWorld(point) {
      return {
        x: (point.x - current.x) / current.scale,
        y: (point.y - current.y) / current.scale,
      }
    },
    worldToScreen(point) {
      return {
        x: current.x + (point.x * current.scale),
        y: current.y + (point.y * current.scale),
      }
    },
    visibleWorldRect(stageSize) {
      return {
        x: -current.x / current.scale,
        y: -current.y / current.scale,
        width: stageSize.width / current.scale,
        height: stageSize.height / current.scale,
      }
    },
  }
}

export function useZoomLabel(store: CameraStore): string {
  return useSyncExternalStore(store.subscribeZoomLabel, store.getZoomLabel, store.getZoomLabel)
}

export function useCameraScale(store: CameraStore): number {
  const subscribe = useCallback(
    (listener: () => void) => store.subscribeScale(listener).unsubscribe,
    [store],
  )
  return useSyncExternalStore(subscribe, store.getScale, store.getScale)
}
