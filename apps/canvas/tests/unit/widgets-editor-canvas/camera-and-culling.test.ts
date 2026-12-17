import { describe, expect, it } from "vitest"

import {
  createCameraStore,
  formatZoomLabel,
  isOpaqueOriginal,
  recognizeOpaqueOriginal,
  zoomAt,
  zoomTo,
  type Viewport,
} from "@/widgets/editor-canvas"

function createImageTarget(): HTMLImageElement {
  return {} as HTMLImageElement
}

describe("formatZoomLabel", () => {
  it("formats scales below 0.1% as <0.1%", () => {
    expect(formatZoomLabel(0)).toBe("<0.1%")
    expect(formatZoomLabel(0.0005)).toBe("<0.1%")
    expect(formatZoomLabel(0.00099)).toBe("<0.1%")
  })

  it("formats scales from 0.1% to below 10% with one decimal place", () => {
    expect(formatZoomLabel(0.001)).toBe("0.1%")
    expect(formatZoomLabel(0.05)).toBe("5.0%")
    expect(formatZoomLabel(0.0994)).toBe("9.9%")
  })

  it("formats scales from 10% up to 1600% as rounded integers", () => {
    expect(formatZoomLabel(0.1)).toBe("10%")
    expect(formatZoomLabel(1)).toBe("100%")
    expect(formatZoomLabel(1.236)).toBe("124%")
    expect(formatZoomLabel(16)).toBe("1600%")
  })
})

describe("createCameraStore", () => {
  it("updates viewport and zoom label state and delivers the latest view to subscribers", () => {
    const store = createCameraStore({ x: 10, y: 20, scale: 1 })
    let latestView: Viewport | undefined
    let latestOverlay: Viewport | undefined
    let zoomLabelNotified = false

    store.subscribe((view) => {
      latestView = view
    })
    store.bindOverlaySync((view) => {
      latestOverlay = view
    })
    store.subscribeZoomLabel(() => {
      zoomLabelNotified = true
    })

    expect(store.get()).toEqual({ x: 10, y: 20, scale: 1 })
    expect(latestOverlay).toEqual({ x: 10, y: 20, scale: 1 })
    expect(store.getZoomLabel()).toBe("100%")

    store.set({ x: 10, y: 20, scale: 1 })
    expect(latestView).toBeUndefined()
    expect(latestOverlay).toEqual({ x: 10, y: 20, scale: 1 })
    expect(zoomLabelNotified).toBe(false)

    store.set({ x: 30, y: 40, scale: 1 })
    expect(store.get()).toEqual({ x: 30, y: 40, scale: 1 })
    expect(latestView).toEqual({ x: 30, y: 40, scale: 1 })
    expect(latestOverlay).toEqual({ x: 30, y: 40, scale: 1 })
    expect(store.getZoomLabel()).toBe("100%")
    expect(zoomLabelNotified).toBe(false)

    store.set({ x: 30, y: 40, scale: 1.5 })
    expect(store.get()).toEqual({ x: 30, y: 40, scale: 1.5 })
    expect(latestView).toEqual({ x: 30, y: 40, scale: 1.5 })
    expect(latestOverlay).toEqual({ x: 30, y: 40, scale: 1.5 })
    expect(store.getZoomLabel()).toBe("150%")
    expect(zoomLabelNotified).toBe(true)

    store.set({ x: 30, y: 40, scale: 1.5 })
    expect(store.get()).toEqual({ x: 30, y: 40, scale: 1.5 })
    expect(latestView).toEqual({ x: 30, y: 40, scale: 1.5 })
    expect(latestOverlay).toEqual({ x: 30, y: 40, scale: 1.5 })
    expect(store.getZoomLabel()).toBe("150%")
  })

  it("shifts observed view y via setViewportOffset without mutating stored y", () => {
    const store = createCameraStore({ x: 15, y: 25, scale: 2 })
    let latestView: Viewport | undefined
    let latestOverlay: Viewport | undefined

    store.subscribe((view) => {
      latestView = view
    })
    store.bindOverlaySync((view) => {
      latestOverlay = view
    })

    store.setViewportOffset(48)
    expect(store.get()).toEqual({ x: 15, y: 25, scale: 2 })
    expect(latestView).toEqual({ x: 15, y: 73, scale: 2 })
    expect(latestOverlay).toEqual({ x: 15, y: 73, scale: 2 })

    store.set({ x: 30, y: 50, scale: 2 })
    expect(store.get()).toEqual({ x: 30, y: 50, scale: 2 })
    expect(latestView).toEqual({ x: 30, y: 98, scale: 2 })
    expect(latestOverlay).toEqual({ x: 30, y: 98, scale: 2 })

    store.setViewportOffset(0)
    expect(store.get()).toEqual({ x: 30, y: 50, scale: 2 })
    expect(latestView).toEqual({ x: 30, y: 50, scale: 2 })
    expect(latestOverlay).toEqual({ x: 30, y: 50, scale: 2 })
  })

  it("stops future notifications after unsubscribe", () => {
    const store = createCameraStore({ x: 0, y: 0, scale: 1 })
    let viewNotifiedAfterUnsubscribe = false
    let overlayView: Viewport | undefined
    let zoomLabelNotifiedAfterUnsubscribe = false

    const viewSubscription = store.subscribe(() => {
      viewNotifiedAfterUnsubscribe = true
    })
    const overlaySubscription = store.bindOverlaySync((view) => {
      overlayView = view
    })
    const unsubscribeZoomLabel = store.subscribeZoomLabel(() => {
      zoomLabelNotifiedAfterUnsubscribe = true
    })

    expect(overlayView).toEqual({ x: 0, y: 0, scale: 1 })

    viewSubscription.unsubscribe()
    overlaySubscription.unsubscribe()
    unsubscribeZoomLabel()

    store.set({ x: 50, y: 80, scale: 2 })
    store.setViewportOffset(24)

    expect(store.get()).toEqual({ x: 50, y: 80, scale: 2 })
    expect(store.getZoomLabel()).toBe("200%")
    expect(viewNotifiedAfterUnsubscribe).toBe(false)
    expect(overlayView).toEqual({ x: 0, y: 0, scale: 1 })
    expect(zoomLabelNotifiedAfterUnsubscribe).toBe(false)
  })

  it("round-trips screenToWorld and worldToScreen accurately and computes visibleWorldRect", () => {
    const store = createCameraStore({ x: 120, y: -60, scale: 2.5 })
    const worldPoint = { x: 40, y: 80 }
    const screenPoint = store.worldToScreen(worldPoint)

    expect(screenPoint).toEqual({ x: 220, y: 140 })
    expect(store.screenToWorld(screenPoint)).toEqual(worldPoint)
    expect(store.visibleWorldRect({ width: 1000, height: 500 })).toEqual({
      x: -48,
      y: 24,
      width: 400,
      height: 200,
    })

    store.set({ x: -50, y: 100, scale: 0.5 })
    const nextScreen = { x: 175, y: 25 }
    const nextWorld = store.screenToWorld(nextScreen)

    expect(nextWorld).toEqual({ x: 450, y: -150 })
    expect(store.worldToScreen(nextWorld)).toEqual(nextScreen)
    expect(store.visibleWorldRect({ width: 800, height: 600 })).toEqual({
      x: 100,
      y: -200,
      width: 1600,
      height: 1200,
    })
  })

  it("notifies subscribeScale immediately on zoom changes and stays silent during pan-only updates", () => {
    const store = createCameraStore({ x: 0, y: 0, scale: 1 })
    const observedScales: number[] = []
    const scaleSubscription = store.subscribeScale(() => {
      observedScales.push(store.getScale())
    })

    expect(store.getScale()).toBe(1)

    store.update((current) => ({ ...current, x: current.x + 60, y: current.y - 40 }))
    store.set({ x: 120, y: -80, scale: 1 })
    store.setViewportOffset(36)
    store.setViewportOffset(0)

    expect(store.getScale()).toBe(1)
    expect(observedScales).toEqual([])

    store.update((current) => zoomTo(current, { x: 200, y: 150 }, 1.5))
    expect(store.getScale()).toBe(1.5)
    expect(observedScales).toEqual([1.5])

    store.update((current) => zoomAt(current, { x: 200, y: 150 }, 1.001))
    expect(observedScales.length).toBe(2)
    expect(observedScales[1]).toBe(store.getScale())

    store.set({ x: 10, y: 20, scale: 2 })
    expect(store.getScale()).toBe(2)
    expect(observedScales.length).toBe(3)
    expect(observedScales[2]).toBe(2)

    store.set({ x: 90, y: 140, scale: 2 })
    expect(observedScales.length).toBe(3)

    scaleSubscription.unsubscribe()
    store.set({ x: 90, y: 140, scale: 0.75 })
    expect(store.getScale()).toBe(0.75)
    expect(observedScales.length).toBe(3)
  })
})

describe("recognizeOpaqueOriginal and isOpaqueOriginal", () => {
  it("marks image targets as opaque when the original blob is a valid JPEG byte stream", async () => {
    const target = createImageTarget()

    expect(isOpaqueOriginal(target)).toBe(false)

    const jpeg = new Blob(
      [
        new Uint8Array([
          0xff, 0xd8,
          0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
          0xff, 0xd9,
        ]),
      ],
      { type: "image/jpeg" },
    )

    await recognizeOpaqueOriginal(target, jpeg)

    expect(isOpaqueOriginal(target)).toBe(true)
  })

  it("keeps PNG byte streams and truncated or unterminated JPEG bytes non-opaque", async () => {
    const pngTarget = createImageTarget()
    const truncatedTarget = createImageTarget()
    const emptyTarget = createImageTarget()
    const unterminatedTarget = createImageTarget()

    const png = new Blob(
      [
        new Uint8Array([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
          0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        ]),
      ],
      { type: "image/png" },
    )
    const truncated = new Blob(
      [new Uint8Array([0xff, 0xd8])],
      { type: "image/jpeg" },
    )
    const empty = new Blob(
      [new Uint8Array([])],
      { type: "image/jpeg" },
    )
    const unterminated = new Blob(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00])],
      { type: "image/jpeg" },
    )

    await recognizeOpaqueOriginal(pngTarget, png)
    await recognizeOpaqueOriginal(truncatedTarget, truncated)
    await recognizeOpaqueOriginal(emptyTarget, empty)
    await recognizeOpaqueOriginal(unterminatedTarget, unterminated)

    expect(isOpaqueOriginal(pngTarget)).toBe(false)
    expect(isOpaqueOriginal(truncatedTarget)).toBe(false)
    expect(isOpaqueOriginal(emptyTarget)).toBe(false)
    expect(isOpaqueOriginal(unterminatedTarget)).toBe(false)
  })
})
