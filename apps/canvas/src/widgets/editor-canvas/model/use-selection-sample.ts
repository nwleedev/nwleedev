import { createContext, useContext, useEffect, useEffectEvent, useState } from "react"

import type { Rect } from "@/entities/project"
import type { ImageSample } from "@/shared/image"

import { sampleSize } from "./selection-contrast"

export type ReadSelectionSample = (
  image: HTMLImageElement,
  original: Blob,
  sample: ImageSample,
  signal: AbortSignal,
) => Promise<Uint8ClampedArray>

export const ReadSelectionSampleContext = createContext<ReadSelectionSample | undefined>(undefined)

type SelectionSample = { image: HTMLImageElement; cropKey: string; pixels: Uint8ClampedArray }

export function useSelectionSample(image: HTMLImageElement | undefined, original: Blob, crop?: Rect) {
  const read = useContext(ReadSelectionSampleContext)
  const [lastSample, setLastSample] = useState<SelectionSample>()
  const readSource = useEffectEvent(() => ({ original, crop }))
  const cropKey = crop ? `${crop.x},${crop.y},${crop.width},${crop.height}` : ""
  const currentSample = lastSample?.image === image && lastSample?.cropKey === cropKey ? lastSample : undefined
  const needsSample = currentSample === undefined

  useEffect(() => {
    if (!read || !image || !needsSample) return
    const request = new AbortController()
    const source = readSource()
    void read(image, source.original, { size: sampleSize, crop: source.crop }, request.signal).then((pixels) => {
      if (!request.signal.aborted) setLastSample({ image, cropKey, pixels })
    }, () => undefined)
    return () => request.abort()
  }, [read, image, cropKey, needsSample])

  return currentSample?.pixels
}
