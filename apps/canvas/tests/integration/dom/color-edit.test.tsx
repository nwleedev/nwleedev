import { useRef, useState } from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test, vi } from "vitest"

import { readMemoBodies, type BorderStyle, type MemoUpdate } from "@/entities/project"
import {
  bindMemoInput,
  BorderFields,
  EditPlacementProvider,
  useColorEdit,
  useImageQuality,
  type EditPlacement,
} from "@/features/edit-project"
import { readMemoViewport, useMemoViewportOffset } from "@/widgets/editor-canvas"

type DeferredPromise = {
  promise: Promise<void>
  resolve: () => void
  reject: (error: Error) => void
}

function createDeferred(): DeferredPromise {
  let resolve: () => void = () => {}
  let reject: (error: Error) => void = () => {}
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

type ColorEditHarnessProps = {
  initialColor: string
  onCommit: (hex: string, applySaved: (nextHex: string) => void) => Promise<void>
}

function ColorEditHarness({ initialColor, onCommit }: ColorEditHarnessProps) {
  const [savedColor, setSavedColor] = useState(initialColor)
  const { color, failed, commitColor, resetDraft } = useColorEdit({
    savedColor,
    onSave: (hex) => onCommit(hex, setSavedColor),
  })

  return (
    <div>
      <output aria-label="현재 색상">{color}</output>
      <output aria-label="저장된 색상">{savedColor}</output>
      <button type="button" onClick={() => { void commitColor("#AA0000") }}>
        첫 번째 색상 저장
      </button>
      <button type="button" onClick={() => { void commitColor("#00BB00") }}>
        두 번째 색상 저장
      </button>
      <button type="button" onClick={resetDraft}>
        초안 초기화
      </button>
      {failed && <p role="alert">색상을 저장하지 못했습니다.</p>}
    </div>
  )
}

test("이전 색상 저장이 뒤늦게 실패해도 최신 확정 색상과 오류 상태를 덮어쓰지 않는다", async () => {
  const first = createDeferred()
  const second = createDeferred()
  const user = userEvent.setup()

  render(
    <ColorEditHarness
      initialColor="#112233"
      onCommit={async (hex, applySaved) => {
        if (hex === "#AA0000") {
          await first.promise
          applySaved(hex)
          return
        }
        await second.promise
        applySaved(hex)
      }}
    />,
  )

  const currentOutput = screen.getByRole("status", { name: "현재 색상" })
  const savedOutput = screen.getByRole("status", { name: "저장된 색상" })

  await user.click(screen.getByRole("button", { name: "첫 번째 색상 저장" }))
  expect(currentOutput.textContent).toBe("#AA0000")
  expect(savedOutput.textContent).toBe("#112233")

  await user.click(screen.getByRole("button", { name: "두 번째 색상 저장" }))
  expect(currentOutput.textContent).toBe("#00BB00")
  expect(savedOutput.textContent).toBe("#112233")

  await act(async () => {
    second.resolve()
    await second.promise
  })

  await waitFor(() => {
    expect(savedOutput.textContent).toBe("#00BB00")
    expect(currentOutput.textContent).toBe("#00BB00")
  })
  expect(screen.queryByRole("alert")).toBeNull()

  await act(async () => {
    first.reject(new Error("이전 저장 실패"))
    await first.promise.catch(() => undefined)
    await Promise.resolve()
  })

  expect(savedOutput.textContent).toBe("#00BB00")
  expect(currentOutput.textContent).toBe("#00BB00")
  expect(screen.queryByRole("alert")).toBeNull()
})

test("최신 색상 저장이 실패하면 오류를 표시하고 초안 초기화와 재시도로 복구한다", async () => {
  let shouldFail = true
  const user = userEvent.setup()

  render(
    <ColorEditHarness
      initialColor="#112233"
      onCommit={async (hex, applySaved) => {
        if (shouldFail) throw new Error("색상 저장 실패")
        applySaved(hex)
      }}
    />,
  )

  const currentOutput = screen.getByRole("status", { name: "현재 색상" })
  const savedOutput = screen.getByRole("status", { name: "저장된 색상" })
  const saveFirstButton = screen.getByRole("button", { name: "첫 번째 색상 저장" })
  const resetButton = screen.getByRole("button", { name: "초안 초기화" })

  await user.click(saveFirstButton)

  const firstAlert = await screen.findByRole("alert")
  expect(firstAlert.textContent).toContain("색상을 저장하지 못했습니다.")
  expect(savedOutput.textContent).toBe("#112233")
  expect(currentOutput.textContent).toBe("#AA0000")

  await user.click(resetButton)
  expect(currentOutput.textContent).toBe("#112233")
  expect(savedOutput.textContent).toBe("#112233")
  expect(screen.queryByRole("alert")).toBeNull()

  await user.click(saveFirstButton)
  expect((await screen.findByRole("alert")).textContent).toContain("색상을 저장하지 못했습니다.")
  expect(savedOutput.textContent).toBe("#112233")

  shouldFail = false
  await user.click(saveFirstButton)

  await waitFor(() => {
    expect(savedOutput.textContent).toBe("#AA0000")
    expect(currentOutput.textContent).toBe("#AA0000")
    expect(screen.queryByRole("alert")).toBeNull()
  })
})

type BorderFieldsHarnessProps = {
  initialBorder: BorderStyle
  onCommit: (next: BorderStyle, applySaved: (saved: BorderStyle) => void) => Promise<void>
}

function BorderFieldsHarness({ initialBorder, onCommit }: BorderFieldsHarnessProps) {
  const [savedBorder, setSavedBorder] = useState<BorderStyle>(initialBorder)

  return (
    <BorderFields
      border={savedBorder}
      onChange={(next) => onCommit(next, setSavedBorder)}
    />
  )
}

function createQualityEditStub(
  onSaveQuality: (id: string, quality: number) => Promise<void>,
): EditPlacement {
  return {
    addImages: async () => ({ lastAddedId: undefined, failedNames: [] }),
    updateQuality: onSaveQuality,
    updateOpacity: async () => {},
    updateLabel: async () => {},
    updateBorder: async () => {},
    updatePlacement: async () => undefined,
    updatePlacementsBatch: async () => undefined,
    deletePlacement: async () => true,
    deletePlacements: async () => true,
    pasteEntries: async () => ({ placementIds: [], groupIds: [], memoIds: [] }),
  }
}

type ImageQualityReaderProps = {
  savedQuality: number
}

function ImageQualityReader({ savedQuality }: ImageQualityReaderProps) {
  const { value, preview, failed, showQuality, saveQuality } = useImageQuality({
    id: "placement-1",
    quality: savedQuality,
  })

  return (
    <div>
      <output aria-label="현재 품질">{value}</output>
      <output aria-label="미리보기 품질">{preview}</output>
      <output aria-label="저장된 품질">{savedQuality}</output>
      <button type="button" onClick={() => showQuality(72)}>
        품질 72 미리보기
      </button>
      <button type="button" onClick={() => showQuality(45)}>
        품질 45 미리보기
      </button>
      <button type="button" onClick={() => { void saveQuality(30) }}>
        품질 30 저장
      </button>
      <button type="button" onClick={() => { void saveQuality(65) }}>
        품질 65 저장
      </button>
      {failed && <p role="alert">이미지 품질을 저장하지 못했습니다.</p>}
    </div>
  )
}

type ImageQualityHarnessProps = {
  initialQuality: number
  onCommit: (quality: number, applySaved: (nextQuality: number) => void) => Promise<void>
}

function ImageQualityHarness({ initialQuality, onCommit }: ImageQualityHarnessProps) {
  const [savedQuality, setSavedQuality] = useState(initialQuality)
  const operations = createQualityEditStub(async (id, quality) => {
    if (id !== "placement-1") throw new Error(`Unexpected placement id: ${id}`)
    await onCommit(quality, setSavedQuality)
  })

  return (
    <EditPlacementProvider value={operations}>
      <ImageQualityReader savedQuality={savedQuality} />
    </EditPlacementProvider>
  )
}

test("테두리 표시 전환 저장이 지연되는 동안 굵기를 바꾸면 최신 활성화 상태와 함께 저장하고 이전 요청 실패는 최신 성공을 덮어쓰지 않는다", async () => {
  const first = createDeferred()
  const second = createDeferred()
  const calls: BorderStyle[] = []
  const user = userEvent.setup()

  render(
    <BorderFieldsHarness
      initialBorder={{ enabled: false, width: 1, color: "#000000" }}
      onCommit={async (next, applySaved) => {
        calls.push(next)
        if (calls.length === 1) {
          await first.promise
          applySaved(next)
          return
        }
        await second.promise
        applySaved(next)
      }}
    />,
  )

  const toggle = screen.getByRole("checkbox", { name: "테두리 표시" })
  const widthInput = screen.getByRole("spinbutton", { name: "테두리 굵기" })

  expect(toggle).toHaveProperty("checked", false)
  expect(widthInput).toHaveProperty("disabled", true)

  await user.click(toggle)

  expect(calls).toEqual([{ enabled: true, width: 1, color: "#000000" }])
  expect(toggle).toHaveProperty("checked", true)
  expect(widthInput).toHaveProperty("disabled", false)

  await user.clear(widthInput)
  await user.type(widthInput, "5")
  await user.keyboard("{Enter}")

  expect(calls).toEqual([
    { enabled: true, width: 1, color: "#000000" },
    { enabled: true, width: 5, color: "#000000" },
  ])

  await act(async () => {
    second.resolve()
    await second.promise
  })

  await waitFor(() => {
    expect(toggle).toHaveProperty("checked", true)
    expect(widthInput).toHaveProperty("value", "5")
  })
  expect(screen.queryByRole("alert")).toBeNull()

  await act(async () => {
    first.reject(new Error("이전 테두리 저장 실패"))
    await first.promise.catch(() => undefined)
    await Promise.resolve()
  })

  expect(toggle).toHaveProperty("checked", true)
  expect(widthInput).toHaveProperty("value", "5")
  expect(screen.queryByRole("alert")).toBeNull()
})

test("테두리 표시 전환 저장이 실패하면 체크박스를 원래 상태로 되돌리고 오류를 표시한 뒤 재시도로 복구한다", async () => {
  const pending = createDeferred()
  let firstAttempt = true
  const user = userEvent.setup()

  render(
    <BorderFieldsHarness
      initialBorder={{ enabled: true, width: 2, color: "#000000" }}
      onCommit={async (next, applySaved) => {
        if (firstAttempt) {
          firstAttempt = false
          await pending.promise
        }
        applySaved(next)
      }}
    />,
  )

  const toggle = screen.getByRole("checkbox", { name: "테두리 표시" })
  expect(toggle).toHaveProperty("checked", true)

  await user.click(toggle)
  expect(toggle).toHaveProperty("checked", false)

  await act(async () => {
    pending.reject(new Error("테두리 저장 실패"))
    await pending.promise.catch(() => undefined)
    await Promise.resolve()
  })

  await waitFor(() => {
    expect(toggle).toHaveProperty("checked", true)
    expect(screen.getByRole("alert").textContent).toBeTruthy()
  })

  await user.click(toggle)

  await waitFor(() => {
    expect(toggle).toHaveProperty("checked", false)
    expect(screen.queryByRole("alert")).toBeNull()
  })
})

test("이미지 JPG 품질 변경은 타이머 대기 없이 미리보기에 즉시 반영되고 저장 실패 시 마지막 저장값으로 복원된다", async () => {
  vi.useFakeTimers()
  const failedSave = createDeferred()
  const succeededSave = createDeferred()

  try {
    render(
      <ImageQualityHarness
        initialQuality={90}
        onCommit={async (quality, applySaved) => {
          if (quality === 30) {
            await failedSave.promise
            applySaved(quality)
            return
          }
          await succeededSave.promise
          applySaved(quality)
        }}
      />,
    )

    const currentOutput = screen.getByRole("status", { name: "현재 품질" })
    const previewOutput = screen.getByRole("status", { name: "미리보기 품질" })
    const savedOutput = screen.getByRole("status", { name: "저장된 품질" })

    expect(currentOutput.textContent).toBe("90")
    expect(previewOutput.textContent).toBe("90")

    fireEvent.click(screen.getByRole("button", { name: "품질 72 미리보기" }))
    expect(currentOutput.textContent).toBe("72")
    expect(previewOutput.textContent).toBe("72")

    fireEvent.click(screen.getByRole("button", { name: "품질 45 미리보기" }))
    expect(currentOutput.textContent).toBe("45")
    expect(previewOutput.textContent).toBe("45")

    fireEvent.click(screen.getByRole("button", { name: "품질 30 저장" }))
    expect(currentOutput.textContent).toBe("30")
    expect(previewOutput.textContent).toBe("30")
    expect(savedOutput.textContent).toBe("90")

    await act(async () => {
      failedSave.reject(new Error("품질 저장 실패"))
      await failedSave.promise.catch(() => undefined)
      await Promise.resolve()
    })

    expect(currentOutput.textContent).toBe("90")
    expect(previewOutput.textContent).toBe("90")
    expect(savedOutput.textContent).toBe("90")
    expect(screen.getByRole("alert").textContent).toContain("이미지 품질을 저장하지 못했습니다.")

    fireEvent.click(screen.getByRole("button", { name: "품질 65 저장" }))
    expect(currentOutput.textContent).toBe("65")
    expect(previewOutput.textContent).toBe("65")

    await act(async () => {
      succeededSave.resolve()
      await succeededSave.promise
    })

    expect(currentOutput.textContent).toBe("65")
    expect(previewOutput.textContent).toBe("65")
    expect(savedOutput.textContent).toBe("65")
    expect(screen.queryByRole("alert")).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test("bindMemoInput은 IME 조합 중 compositionend 없이 dispose를 호출해도 조합 중인 문자열을 커밋해 저장한다", async () => {
  const textarea = document.createElement("textarea")
  document.body.append(textarea)
  const savedUpdates: MemoUpdate[] = []
  const failureReports: boolean[] = []

  try {
    const binding = bindMemoInput(
      textarea,
      "memo-ime",
      async (update) => {
        savedUpdates.push(update)
      },
      (failed) => {
        failureReports.push(failed)
      },
    )

    textarea.dispatchEvent(new Event("compositionstart"))
    expect(binding.isComposing()).toBe(true)

    textarea.value = "조합중문자열"
    textarea.setSelectionRange(textarea.value.length, textarea.value.length)
    expect(savedUpdates.length).toBe(0)

    await expect(binding.dispose()).resolves.toBeUndefined()

    expect(savedUpdates.length).toBeGreaterThan(0)
    expect(readMemoBodies(savedUpdates).get("memo-ime")).toBe("조합중문자열")
    expect(failureReports.includes(true)).toBe(false)
  } finally {
    textarea.remove()
  }
})

type MemoViewportHarnessProps = {
  initial: { width: number; height: number; scale: number }
  origin: number
  scale: number
  onOffset: (value: number) => void
}

function MemoViewportHarness({ initial, origin, scale, onOffset }: MemoViewportHarnessProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const inspectorRef = useRef<HTMLElement | null>(null)
  const offset = useMemoViewportOffset(canvasRef, inputRef, inspectorRef, initial, origin, scale)
  onOffset(offset)

  return (
    <div ref={canvasRef}>
      <textarea
        ref={inputRef}
        aria-label="메모"
        defaultValue={"첫 줄\n둘째 줄\n셋째 줄"}
        style={{ fontSize: "16px", lineHeight: "16px" }}
      />
      <output aria-label="뷰포트 오프셋">{offset}</output>
    </div>
  )
}

function createDomRect(rect: { x: number; y: number; width: number; height: number }): DOMRectReadOnly {
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    top: rect.y,
    left: rect.x,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
    toJSON: () => rect,
  }
}

test("useMemoViewportOffset은 origin이나 scale이 갱신되어도 계산된 오프셋을 0으로 리셋하지 않는다", async () => {
  const previousViewport = Object.getOwnPropertyDescriptor(window, "visualViewport")
  const previousIntersection = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver")
  const previousResize = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver")

  const viewportListeners = new EventTarget()
  const mockVisualViewport = {
    width: 390,
    height: 420,
    scale: 1,
    offsetTop: 0,
    offsetLeft: 0,
    pageTop: 0,
    pageLeft: 0,
    onresize: null,
    onscroll: null,
    addEventListener: viewportListeners.addEventListener.bind(viewportListeners),
    removeEventListener: viewportListeners.removeEventListener.bind(viewportListeners),
    dispatchEvent: viewportListeners.dispatchEvent.bind(viewportListeners),
  }

  class MockResizeObserver {
    private readonly callback: ResizeObserverCallback

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback
    }

    observe(target: Element) {
      const entry = {
        target,
        contentRect: createDomRect({ x: 0, y: 0, width: 200, height: 120 }),
        borderBoxSize: [],
        contentBoxSize: [],
        devicePixelContentBoxSize: [],
      } as unknown as ResizeObserverEntry
      this.callback([entry], this as unknown as ResizeObserver)
    }

    unobserve() {}
    disconnect() {}
  }

  class MockIntersectionObserver {
    private readonly callback: IntersectionObserverCallback
    private readonly root: Element | Document | null

    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      this.callback = callback
      this.root = options?.root ?? null
    }

    observe(target: Element) {
      if (this.root) {
        const entry = {
          target,
          isIntersecting: true,
          intersectionRatio: 1,
          time: 0,
          rootBounds: createDomRect({ x: 0, y: 0, width: 200, height: 120 }),
          boundingClientRect: createDomRect({ x: 10, y: 32, width: 2, height: 16 }),
          intersectionRect: createDomRect({ x: 10, y: 32, width: 2, height: 16 }),
        } as IntersectionObserverEntry
        this.callback([entry], this as unknown as IntersectionObserver)
        return
      }
      const entry = {
        target,
        isIntersecting: true,
        intersectionRatio: 1,
        time: 0,
        rootBounds: null,
        boundingClientRect: createDomRect({ x: 0, y: 0, width: 390, height: 844 }),
        intersectionRect: createDomRect({ x: 0, y: 0, width: 390, height: 844 }),
      } as IntersectionObserverEntry
      this.callback([entry], this as unknown as IntersectionObserver)
    }

    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }

  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: mockVisualViewport,
  })
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: MockIntersectionObserver,
  })
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: MockResizeObserver,
  })

  try {
    expect(readMemoViewport()).toEqual({ width: 390, height: 420, scale: 1 })

    const initialViewport = { width: 390, height: 844, scale: 1 }
    const observedOffsets: number[] = []
    const rendered = render(
      <MemoViewportHarness
        initial={initialViewport}
        origin={410}
        scale={1}
        onOffset={(value) => {
          observedOffsets.push(value)
        }}
      />,
    )

    const textarea = screen.getByRole("textbox", { name: "메모" }) as HTMLTextAreaElement
    const output = screen.getByRole("status", { name: "뷰포트 오프셋" })

    act(() => {
      textarea.focus()
    })

    await waitFor(() => {
      expect(Number(output.textContent)).toBeLessThan(0)
    })

    const computedOffset = Number(output.textContent)
    expect(computedOffset).toBe(-38)

    const beforeUpdatesIndex = observedOffsets.length
    rendered.rerender(
      <MemoViewportHarness
        initial={initialViewport}
        origin={408}
        scale={1}
        onOffset={(value) => {
          observedOffsets.push(value)
        }}
      />,
    )
    expect(Number(output.textContent)).toBe(computedOffset)

    rendered.rerender(
      <MemoViewportHarness
        initial={initialViewport}
        origin={408}
        scale={1.1}
        onOffset={(value) => {
          observedOffsets.push(value)
        }}
      />,
    )

    await waitFor(() => {
      expect(Number(output.textContent)).toBeLessThan(0)
    })

    const offsetsAfterUpdate = observedOffsets.slice(beforeUpdatesIndex)
    expect(offsetsAfterUpdate.includes(0)).toBe(false)
  } finally {
    if (previousViewport) {
      Object.defineProperty(window, "visualViewport", previousViewport)
    } else {
      Reflect.deleteProperty(window, "visualViewport")
    }
    if (previousIntersection) {
      Object.defineProperty(globalThis, "IntersectionObserver", previousIntersection)
    } else {
      Reflect.deleteProperty(globalThis, "IntersectionObserver")
    }
    if (previousResize) {
      Object.defineProperty(globalThis, "ResizeObserver", previousResize)
    } else {
      Reflect.deleteProperty(globalThis, "ResizeObserver")
    }
  }
})
