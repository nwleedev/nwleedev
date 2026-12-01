import type { PropsWithChildren } from "react"

import { sampleImage } from "@/shared/image"
import { requestWorker } from "@/shared/worker"
import { ReadSelectionSampleContext, type ReadSelectionSample } from "@/widgets/editor-canvas/composition"

import SelectionSampleWorker from "./selection-sample-worker?worker&inline"

const readSelectionSample: ReadSelectionSample = async (image, original, sample, signal) => {
  try {
    return await requestWorker(
      () => new SelectionSampleWorker(),
      { original, sample },
      (pixels) => pixels instanceof Uint8ClampedArray ? pixels : undefined,
      signal,
    )
  } catch {
    signal.throwIfAborted()
    const tile = document.createElement("canvas")
    tile.width = sample.size
    tile.height = sample.size
    const context = tile.getContext("2d", { willReadFrequently: true })
    if (!context) throw new Error("Image sampling requires a 2D context")
    return sampleImage(context, image, sample)
  }
}

export function SelectionSampleProvider({ children }: PropsWithChildren) {
  return <ReadSelectionSampleContext value={readSelectionSample}>{children}</ReadSelectionSampleContext>
}
