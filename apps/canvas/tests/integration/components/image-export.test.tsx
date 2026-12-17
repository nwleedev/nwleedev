import { expect, test, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import "@/shared/styles/index.css"
import type { ProjectDocument } from "@/entities/project"
import {
  ImageExport,
  RenderExportProvider,
  type ExportRequest,
  type ExportResult,
  type RenderExport,
} from "@/features/export-image"
import { maximumExportBytes } from "@/shared/export"
import { ToastProvider } from "@/shared/ui"

import { buildAsset, buildPlacement } from "../../support/project-document"

const desktopViewportWidth = 1280
const desktopViewportHeight = 800
const sampleImageWidth = 40
const sampleImageHeight = 30
const samplePlacementWidth = 160
const samplePlacementHeight = 120
const rgbaColorPattern = /^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)$/i
const dragFractions = [0.8, 0.7, 0.6, 0.5] as const
const dragStartFraction = 0.9

type Deferred<Value> = {
  promise: Promise<Value>
  resolve: (value: Value) => void
  reject: (reason?: unknown) => void
}

function createDeferred<Value>(): Deferred<Value> {
  let resolve: (value: Value) => void = () => undefined
  let reject: (reason?: unknown) => void = () => undefined
  const promise = new Promise<Value>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function readBackgroundAlpha(cssColor: string): number {
  const normalized = cssColor.trim().toLowerCase()
  if (normalized === "transparent") return 0
  const match = rgbaColorPattern.exec(normalized)
  if (!match) {
    throw new Error(`Expected RGB(A) color string, received: ${cssColor}`)
  }
  return match[4] === undefined ? 1 : Number(match[4])
}

function measureElementBounds(element: Element): Promise<DOMRectReadOnly> {
  return new Promise((resolve) => {
    const observer = new IntersectionObserver(([entry]) => {
      observer.disconnect()
      resolve(entry.boundingClientRect)
    })
    observer.observe(element)
  })
}

async function createPngBlob(color: string): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = sampleImageWidth
  canvas.height = sampleImageHeight
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas 2D is unavailable")
  context.fillStyle = color
  context.fillRect(0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error("PNG blob creation failed"))
    }, "image/png")
  })
}

function createOversizedBlob(base: Blob): Blob {
  const oversized = new Blob([base], { type: "image/jpeg" })
  Object.defineProperty(oversized, "size", { value: maximumExportBytes + 1 })
  return oversized
}

async function createExportDocument(): Promise<ProjectDocument> {
  const original = await createPngBlob("#ee5165")
  const asset = buildAsset({
    id: "export-asset-1",
    projectId: "export-project-1",
    originalWidth: sampleImageWidth,
    originalHeight: sampleImageHeight,
    original,
  })
  const placement = buildPlacement({
    id: "export-placement-1",
    projectId: "export-project-1",
    assetId: asset.id,
    width: samplePlacementWidth,
    height: samplePlacementHeight,
  })
  return {
    project: {
      id: "export-project-1",
      title: "내보내기 패널 테스트",
      updatedAt: 0,
      revision: 1,
    },
    assets: [asset],
    placements: [placement],
    groups: [],
    memos: [],
    memoUpdates: [],
  }
}

function DesktopImageExportHarness({
  document,
  renderExport,
}: {
  document: ProjectDocument
  renderExport: RenderExport
}) {
  return (
    <ToastProvider mobile={false}>
      <RenderExportProvider value={renderExport}>
        <ImageExport document={document} desktop active close={vi.fn()} />
      </RenderExportProvider>
    </ToastProvider>
  )
}

function dispatchTrackPointer(
  target: Element,
  type: "pointerdown" | "pointermove" | "pointerup",
  clientX: number,
  clientY: number,
) {
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    isPrimary: true,
    pointerId: 1,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    clientX,
    clientY,
  }))
}

test("데스크톱 JPG 품질 슬라이더 연속 드래그 중 중복 렌더를 억제하고 대기 중 기존 미리보기와 진행 상태를 유지한다", async () => {
  const initialWidth = window.innerWidth
  const initialHeight = window.innerHeight
  let screen: Awaited<ReturnType<typeof render>> | null = null

  try {
    await page.viewport(desktopViewportWidth, desktopViewportHeight)
    const sampleDocument = await createExportDocument()
    const initialBlob = await createPngBlob("#ee5165")
    const updatedBlob = await createPngBlob("#2563eb")
    const calls: Array<{ format: ExportRequest["format"]; quality: number; previewOnly?: boolean }> = []
    let gateEnabled = false
    let pendingRender: Deferred<ExportResult> | undefined

    const renderExport: RenderExport = (request) => {
      calls.push({
        format: request.format,
        quality: request.quality,
        previewOnly: request.previewOnly,
      })
      const shouldGate = gateEnabled && (request.format === "jpg")
      if (shouldGate) {
        const deferred = createDeferred<ExportResult>()
        pendingRender = deferred
        return deferred.promise
      }
      return Promise.resolve({ blob: initialBlob, clippedMemo: false })
    }

    screen = await render(
      <DesktopImageExportHarness document={sampleDocument} renderExport={renderExport} />,
    )

    const dialog = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
    await expect.element(dialog).toBeVisible()

    const previewImage = dialog.getByRole("img", { name: "내보내기 미리보기", exact: true })
    const saveButton = dialog.getByRole("button", { name: "이미지 저장", exact: true })
    await expect.element(previewImage).toBeVisible()
    await expect.element(saveButton).toBeEnabled()

    const formats = dialog.getByRole("radiogroup", { name: "파일 형식" })
    await formats.getByText("JPG", { exact: true }).click()

    const qualitySlider = dialog.getByRole("slider", { name: "전체 JPG 품질" })
    await expect.element(qualitySlider).toBeEnabled()
    await expect.poll(() => calls.some((entry) => entry.format === "jpg")).toBe(true)
    await expect.element(saveButton).toBeEnabled()
    await expect.element(saveButton).not.toHaveAttribute("data-pending")

    const initialJpgSrc = previewImage.element().getAttribute("src")
    expect(initialJpgSrc).toBeTruthy()

    calls.length = 0
    gateEnabled = true

    const track = dialog.getByRole("group", { name: "전체 JPG 품질 트랙", exact: true })
    const trackBox = await measureElementBounds(track.element())
    const centerY = trackBox.top + (trackBox.height / 2)
    const startX = trackBox.left + (trackBox.width * dragStartFraction)

    dispatchTrackPointer(track.element(), "pointerdown", startX, centerY)
    for (const fraction of dragFractions) {
      const moveX = trackBox.left + (trackBox.width * fraction)
      dispatchTrackPointer(track.element(), "pointermove", moveX, centerY)
    }

    const readSliderValue = () => {
      const element = qualitySlider.element()
      return Number(element instanceof HTMLInputElement ? element.value : "100")
    }
    await expect.poll(readSliderValue).toBeLessThanOrEqual(60)
    const draggedQuality = readSliderValue()
    expect(draggedQuality).toBeLessThan(100)
    expect(calls.length).toBe(0)

    const finalFraction = dragFractions[dragFractions.length - 1]
    const endX = trackBox.left + (trackBox.width * finalFraction)
    dispatchTrackPointer(track.element(), "pointerup", endX, centerY)

    await expect.poll(() => calls.length).toBe(1)
    expect(calls[0]?.format).toBe("jpg")
    expect(calls[0]?.quality).toBeCloseTo(draggedQuality / 100, 2)

    await expect.element(previewImage).toBeVisible()
    expect(previewImage.element().getAttribute("src")).toBe(initialJpgSrc)

    const updatingStatus = dialog.getByRole("status", { name: "미리보기를 갱신하는 중입니다." })
    await expect.element(updatingStatus).toBeVisible()
    await expect.element(saveButton).toHaveAttribute("data-pending", "true")
    await expect.element(saveButton).toHaveAttribute("aria-disabled", "true")

    expect(pendingRender).toBeDefined()
    pendingRender?.resolve({ blob: updatedBlob, clippedMemo: false })

    await expect.element(updatingStatus).not.toBeInTheDocument()
    await expect.poll(() => previewImage.element().getAttribute("src")).not.toBe(initialJpgSrc)
    await expect.element(saveButton).not.toHaveAttribute("data-pending")
    await expect.element(saveButton).not.toHaveAttribute("aria-disabled", "true")
    await expect.element(saveButton).toBeEnabled()
  } finally {
    if (screen) {
      await screen.unmount()
    }
    await page.viewport(initialWidth, initialHeight)
  }
})

test("데스크톱 내보내기에서 64 MiB를 초과하면 저장을 차단하고 PNG 전환 시 정상 복구한다", async () => {
  const initialWidth = window.innerWidth
  const initialHeight = window.innerHeight
  let screen: Awaited<ReturnType<typeof render>> | null = null

  try {
    await page.viewport(desktopViewportWidth, desktopViewportHeight)
    const sampleDocument = await createExportDocument()
    const validBlob = await createPngBlob("#10b981")
    const oversizedBlob = createOversizedBlob(validBlob)

    const renderExport: RenderExport = (request) => {
      const exceedsLimit = (request.format === "jpg") && (!request.previewOnly)
      if (exceedsLimit) {
        return Promise.resolve({ blob: oversizedBlob, clippedMemo: false })
      }
      return Promise.resolve({ blob: validBlob, clippedMemo: false })
    }

    screen = await render(
      <DesktopImageExportHarness document={sampleDocument} renderExport={renderExport} />,
    )

    const dialog = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
    await expect.element(dialog).toBeVisible()

    const formats = dialog.getByRole("radiogroup", { name: "파일 형식" })
    const saveButton = dialog.getByRole("button", { name: "이미지 저장", exact: true })
    const noticeAlert = dialog.getByRole("alert")

    await expect.element(saveButton).toBeEnabled()
    await expect.element(noticeAlert).not.toHaveTextContent(/64 MiB/)

    await formats.getByText("JPG", { exact: true }).click()
    await expect.element(noticeAlert).toHaveTextContent(/64 MiB/)
    await expect.element(saveButton).toBeDisabled()

    await formats.getByText("PNG", { exact: true }).click()
    await expect.element(noticeAlert).not.toHaveTextContent(/64 MiB/)
    await expect.element(saveButton).toBeEnabled()
    await expect.element(saveButton).not.toHaveAttribute("aria-disabled", "true")
  } finally {
    if (screen) {
      await screen.unmount()
    }
    await page.viewport(initialWidth, initialHeight)
  }
})

test("데스크톱 출력 범위 조절 아이콘 버튼은 hover와 press 상태에서도 불투명 배경을 유지한다", async () => {
  const initialWidth = window.innerWidth
  const initialHeight = window.innerHeight
  let screen: Awaited<ReturnType<typeof render>> | null = null

  try {
    await page.viewport(desktopViewportWidth, desktopViewportHeight)
    const sampleDocument = await createExportDocument()
    const validBlob = await createPngBlob("#ee5165")
    const renderExport: RenderExport = () => Promise.resolve({ blob: validBlob, clippedMemo: false })

    screen = await render(
      <DesktopImageExportHarness document={sampleDocument} renderExport={renderExport} />,
    )

    const dialog = page.getByRole("dialog", { name: "이미지 내보내기", exact: true })
    await expect.element(dialog).toBeVisible()

    const rangeButton = dialog.getByRole("button", { name: "출력 범위 조절", exact: true })
    await expect.element(rangeButton).toBeVisible()

    const idleAlpha = readBackgroundAlpha(getComputedStyle(rangeButton.element()).backgroundColor)
    expect(idleAlpha).toBe(1)

    await userEvent.hover(rangeButton)
    await expect.element(rangeButton).toHaveAttribute("data-hovered", "true")
    const hoveredAlpha = readBackgroundAlpha(getComputedStyle(rangeButton.element()).backgroundColor)
    expect(hoveredAlpha).toBe(1)

    rangeButton.element().dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      isPrimary: true,
      pointerId: 2,
      button: 0,
      buttons: 1,
    }))
    try {
      await expect.element(rangeButton).toHaveAttribute("data-pressed", "true")
      const pressedAlpha = readBackgroundAlpha(
        getComputedStyle(rangeButton.element()).backgroundColor,
      )
      expect(pressedAlpha).toBe(1)
    } finally {
      rangeButton.element().dispatchEvent(new PointerEvent("pointercancel", {
        bubbles: true,
        cancelable: true,
        isPrimary: true,
        pointerId: 2,
      }))
    }
  } finally {
    if (screen) {
      await screen.unmount()
    }
    await page.viewport(initialWidth, initialHeight)
  }
})
