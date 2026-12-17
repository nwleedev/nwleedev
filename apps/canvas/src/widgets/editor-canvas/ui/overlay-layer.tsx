import type Konva from "konva"
import { memo, useEffect, useEffectEvent, useRef, useState, type Ref } from "react"
import { Group, Layer, Rect as KonvaRect } from "react-konva"

import type { Rect } from "@/entities/project"

import type { CameraStore } from "../model/camera-store"

const arrivalDurationMs = 300
const pulseStartOutset = 2
const pulseEndOutset = 10
const pulseStartOpacity = 0.95
const reducedMotionOutset = 3
const reducedMotionOpacity = 0.9
const ringStrokeWidth = 2

export type ArrivalRingEntry = {
  id: string
  rect: Rect
}

export type OverlayLayerProps = {
  bindRoot?: Ref<Konva.Group>
  cameraStore: CameraStore
  arrivalRects: readonly ArrivalRingEntry[]
  arrivalToken: number
  ringColor: string
  onComplete?: () => void
}

function prefersReducedMotion(): boolean {
  const noMatchMedia = (typeof window === "undefined") || (typeof window.matchMedia !== "function")
  if (noMatchMedia) return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export const OverlayLayer = memo(function OverlayLayer({
  bindRoot,
  cameraStore,
  arrivalRects,
  arrivalToken,
  ringColor,
  onComplete,
}: OverlayLayerProps) {
  const layerRef = useRef<Konva.Layer>(null)
  const rectNodesRef = useRef<Map<string, Konva.Rect>>(new Map())
  const [completedToken, setCompletedToken] = useState(0)
  const notifyComplete = useEffectEvent(() => {
    onComplete?.()
  })

  const hasEntries = (arrivalToken > 0) && (arrivalRects.length > 0)

  useEffect(() => {
    if (!hasEntries) return

    function applyFrame(outsetScreen: number, opacity: number): void {
      const scale = cameraStore.get().scale
      const worldOutset = outsetScreen / scale
      for (const { id, rect } of arrivalRects) {
        const node = rectNodesRef.current.get(id)
        if (!node) continue
        node.x(rect.x - worldOutset)
        node.y(rect.y - worldOutset)
        node.width(rect.width + (worldOutset * 2))
        node.height(rect.height + (worldOutset * 2))
        node.opacity(opacity)
      }
      layerRef.current?.batchDraw()
    }

    if (prefersReducedMotion()) {
      applyFrame(reducedMotionOutset, reducedMotionOpacity)
      const timerId = window.setTimeout(() => {
        setCompletedToken(arrivalToken)
        notifyComplete()
      }, arrivalDurationMs)
      return () => {
        window.clearTimeout(timerId)
      }
    }

    let rafId = 0
    const startTime = performance.now()
    applyFrame(pulseStartOutset, pulseStartOpacity)

    const step = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(1, Math.max(0, elapsed / arrivalDurationMs))
      if (progress >= 1) {
        setCompletedToken(arrivalToken)
        notifyComplete()
        return
      }
      const outset = pulseStartOutset + ((pulseEndOutset - pulseStartOutset) * progress)
      const opacity = pulseStartOpacity * (1 - progress)
      applyFrame(outset, opacity)
      rafId = window.requestAnimationFrame(step)
    }

    rafId = window.requestAnimationFrame(step)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [arrivalRects, arrivalToken, cameraStore, hasEntries])

  const active = hasEntries && (completedToken !== arrivalToken)
  const reduced = active ? prefersReducedMotion() : false
  const initialOutset = reduced ? reducedMotionOutset : pulseStartOutset
  const initialOpacity = reduced ? reducedMotionOpacity : pulseStartOpacity
  const worldOutset = initialOutset / cameraStore.get().scale

  return (
    <Layer ref={layerRef} listening={false}>
      <Group ref={bindRoot}>
        {active && arrivalRects.map(({ id, rect }) => (
          <KonvaRect
            key={id}
            ref={(node) => {
              if (node) {
                rectNodesRef.current.set(id, node)
              } else {
                rectNodesRef.current.delete(id)
              }
            }}
            x={rect.x - worldOutset}
            y={rect.y - worldOutset}
            width={rect.width + (worldOutset * 2)}
            height={rect.height + (worldOutset * 2)}
            stroke={ringColor}
            strokeWidth={ringStrokeWidth}
            strokeScaleEnabled={false}
            fillEnabled={false}
            opacity={initialOpacity}
            listening={false}
          />
        ))}
      </Group>
    </Layer>
  )
})
