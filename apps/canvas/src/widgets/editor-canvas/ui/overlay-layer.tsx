import type Konva from "konva"
import { useEffect, useEffectEvent, useState, type Ref } from "react"
import { Group, Layer, Rect as KonvaRect } from "react-konva"

import type { Rect } from "@/entities/project"

import type { Viewport } from "../model/viewport"

const arrivalDurationMs = 300
const pulseStartOutset = 2
const pulseEndOutset = 10
const pulseStartOpacity = 0.95
const reducedMotionOutset = 3
const reducedMotionOpacity = 0.9
const ringStrokeWidth = 2

type ArrivalFrame = {
  token: number
  outset: number
  opacity: number
}

export type ArrivalRingEntry = {
  id: string
  rect: Rect
}

export type OverlayLayerProps = {
  bindRoot?: Ref<Konva.Group>
  view?: Viewport
  arrivalRects: readonly ArrivalRingEntry[]
  arrivalToken: number
  ringColor: string
  onComplete?: () => void
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function OverlayLayer({
  bindRoot,
  view,
  arrivalRects,
  arrivalToken,
  ringColor,
  onComplete,
}: OverlayLayerProps) {
  const [frame, setFrame] = useState<ArrivalFrame>()
  const [completedToken, setCompletedToken] = useState(0)
  const notifyComplete = useEffectEvent(() => {
    onComplete?.()
  })

  const hasEntries = arrivalToken > 0 && arrivalRects.length > 0

  useEffect(() => {
    if (!hasEntries) return

    if (prefersReducedMotion()) {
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
      setFrame({ token: arrivalToken, outset, opacity })
      rafId = window.requestAnimationFrame(step)
    }

    rafId = window.requestAnimationFrame(step)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [arrivalToken, hasEntries])

  const active = hasEntries && completedToken !== arrivalToken
  const reduced = active ? prefersReducedMotion() : false
  const currentOutset = frame?.token === arrivalToken
    ? frame.outset
    : (reduced ? reducedMotionOutset : pulseStartOutset)
  const currentOpacity = frame?.token === arrivalToken
    ? frame.opacity
    : (reduced ? reducedMotionOpacity : pulseStartOpacity)
  const scale = view?.scale ?? 1
  const worldOutset = currentOutset / scale

  return (
    <Layer listening={false}>
      <Group
        ref={bindRoot}
        x={view?.x}
        y={view?.y}
        scaleX={view?.scale}
        scaleY={view?.scale}
      >
        {active && arrivalRects.map(({ id, rect }) => (
          <KonvaRect
            key={id}
            x={rect.x - worldOutset}
            y={rect.y - worldOutset}
            width={rect.width + (worldOutset * 2)}
            height={rect.height + (worldOutset * 2)}
            stroke={ringColor}
            strokeWidth={ringStrokeWidth}
            strokeScaleEnabled={false}
            fillEnabled={false}
            opacity={currentOpacity}
            listening={false}
          />
        ))}
      </Group>
    </Layer>
  )
}
