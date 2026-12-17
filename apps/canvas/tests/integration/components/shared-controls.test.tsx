import { createRef, useRef, useState, type RefObject } from "react"
import { SheetContent } from "react-aria-components/Sheet"
import { expect, test, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import "@/shared/styles/index.css"
import { contrastRatio, hexChannels, relativeLuminance } from "@/shared/color"
import { observeElementBounds } from "@/shared/input"
import {
  BlobImage,
  Checkbox,
  Choice,
  ColorPicker,
  IconButton,
  MobileSheet,
  OverlayScrollArea,
  Popover,
  ToggleButtonGroup,
  ToggleButtonItem,
  Tooltip,
  UnitField,
  useMobileSheetDismiss,
} from "@/shared/ui"

const defaultPickerPresets = ["#EE5165", "#2563EB", "#10B981"] as const
const responsivePickerPresets = [
  "#EE5165",
  "#2563EB",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#14B8A6",
  "#111827",
] as const
const initialChromaticHex = "#3366FF"
const minimumExpectedBlueHue = 215
const maximumExpectedBlueHue = 235
const darkSurfaceBackgroundHex = "#141317"
const lightPanelSurfaceRgb = "rgb(255, 252, 248)"
const lightSurfaceErrorRgb = "rgb(154, 40, 61)"
const wcagAaMinimumContrast = 4.5
const samplePngSize = 24
const sortChoiceOptions = {
  updated: "최신 업데이트순",
  created: "생성 날짜순",
  name: "이름순",
} as const
type SortChoiceKey = keyof typeof sortChoiceOptions
const rgbColorPattern = /^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)/i
const rgbaAlphaPattern = /^rgba\(\s*\d+(?:\.\d+)?[,\s]+\d+(?:\.\d+)?[,\s]+\d+(?:\.\d+)?[,\s/]+(\d+(?:\.\d+)?)\s*\)$/i
const colorAreaNamePattern = /채도와 명도/
const desktopViewportWidth = 1280
const desktopViewportHeight = 800
const compactViewportWidth = 390
const compactViewportHeight = 844
const minimumDesktopControlHeight = 24
const maximumDesktopControlHeight = 34
const minimumTouchControlHeight = 44
const sheetRestingHeight = "360px"
const sheetScrollOffset = 40
const tooltipEarlyCheckMs = 100
const tooltipEarlyAbsenceTimeoutMs = 50
const tooltipHoverVisibleTimeoutMs = 450
const tooltipHoverWaitTimeoutMs = 700
const tooltipWarmupSwitchTimeoutMs = 180
const tooltipImmediateOpenTimeoutMs = 180
const tooltipImmediateDismissTimeoutMs = 200
const tooltipCooldownMs = 220
const tooltipAfterDelayWaitMs = 420
const maximumTooltipHeight = 28
const minimumTooltipOffset = 4
const darkTooltipMaxLuminance = 0.1
const tooltipFontSize = "12px"
const tooltipBorderWidth = "1px"
const touchPointerId = 10

function readInputValue(element: Element): string {
  return element instanceof HTMLInputElement ? element.value : ""
}

function readElementHeight(element: Element): number {
  return element instanceof HTMLElement ? element.offsetHeight : 0
}

function parseRgbChannels(cssColor: string): readonly [number, number, number] {
  const match = rgbColorPattern.exec(cssColor.trim())
  if (!match) {
    throw new Error(`Expected RGB color string, received: ${cssColor}`)
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])] as const
}

function contrastAgainstDarkSurface(cssColor: string): number {
  const foreground = parseRgbChannels(cssColor)
  const background = hexChannels(darkSurfaceBackgroundHex)
  if (!background) {
    throw new Error(`Invalid dark surface hex: ${darkSurfaceBackgroundHex}`)
  }
  const foregroundLuminance = relativeLuminance(foreground[0], foreground[1], foreground[2])
  const backgroundLuminance = relativeLuminance(background[0], background[1], background[2])
  return contrastRatio(foregroundLuminance, backgroundLuminance)
}

function contrastBetweenRgb(foregroundCss: string, backgroundCss: string): number {
  const foreground = parseRgbChannels(foregroundCss)
  const background = parseRgbChannels(backgroundCss)
  const foregroundLuminance = relativeLuminance(foreground[0], foreground[1], foreground[2])
  const backgroundLuminance = relativeLuminance(background[0], background[1], background[2])
  return contrastRatio(foregroundLuminance, backgroundLuminance)
}

function readColorAlpha(cssColor: string): number {
  const normalized = cssColor.trim().toLowerCase()
  if (normalized === "transparent") return 0
  const rgbaMatch = rgbaAlphaPattern.exec(normalized)
  if (rgbaMatch) return Number(rgbaMatch[1])
  return rgbColorPattern.test(normalized) ? 1 : 0
}

function wait(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, durationMs)
  })
}

function readObservedBounds(element: Element): Promise<DOMRect> {
  return new Promise((resolve) => {
    let settled = false
    let subscription: { unsubscribe: () => void } | null = null
    subscription = observeElementBounds(element, (rect) => {
      if (settled) return
      settled = true
      subscription?.unsubscribe()
      resolve(rect)
    })
  })
}

function rectEdgeGap(first: DOMRect, second: DOMRect): number {
  const leftGap = first.left - second.right
  const rightGap = second.left - first.right
  const topGap = first.top - second.bottom
  const bottomGap = second.top - first.bottom
  const horizontalGap = Math.max(leftGap, rightGap, 0)
  const verticalGap = Math.max(topGap, bottomGap, 0)
  return Math.max(horizontalGap, verticalGap)
}

async function createValidPngBlob(color: string): Promise<Blob> {
  const canvas = document.createElement("canvas")
  canvas.width = samplePngSize
  canvas.height = samplePngSize
  const context = canvas.getContext("2d")
  if (!context) {
    throw new Error("Canvas 2D is unavailable")
  }
  context.fillStyle = color
  context.fillRect(0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error("PNG blob creation failed"))
    }, "image/png")
  })
}

function DarkSurfaceChoiceHarness() {
  const [selected, setSelected] = useState<SortChoiceKey>("updated")

  return (
    <div className="dark-detail-surface">
      <Choice
        label="정렬 기준"
        value={selected}
        options={sortChoiceOptions}
        onChange={setSelected}
      />
    </div>
  )
}

function BlobImageHarness({
  original,
  onError,
}: {
  original: Blob
  onError: () => void
}) {
  return <BlobImage original={original} alt="카드 미리보기" onError={onError} />
}

function CheckboxHarness({ onChange }: { onChange: (selected: boolean) => void }) {
  const [selected, setSelected] = useState(false)

  function handleChange(next: boolean) {
    setSelected(next)
    onChange(next)
  }

  return <Checkbox label="배경 투명" isSelected={selected} onChange={handleChange} />
}

function ToggleGroupHarness() {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(["left"]))

  return (
    <ToggleButtonGroup
      aria-label="정렬"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={selected}
      onSelectionChange={setSelected}
    >
      <ToggleButtonItem id="left">왼쪽</ToggleButtonItem>
      <ToggleButtonItem id="center">가운데</ToggleButtonItem>
      <ToggleButtonItem id="right">오른쪽</ToggleButtonItem>
    </ToggleButtonGroup>
  )
}

function ColorPickerHarness({
  initialHex = "#EE5165",
  presets = defaultPickerPresets,
  onChange,
  onChangeEnd,
}: {
  initialHex?: string
  presets?: readonly string[]
  onChange: (hex: string) => void
  onChangeEnd: (hex: string) => void
}) {
  const [hex, setHex] = useState(initialHex)

  function handleChange(nextHex: string) {
    setHex(nextHex)
    onChange(nextHex)
  }

  function handleChangeEnd(nextHex: string) {
    setHex(nextHex)
    onChangeEnd(nextHex)
  }

  return (
    <ColorPicker
      value={hex}
      onChange={handleChange}
      onChangeEnd={handleChangeEnd}
      presets={presets}
    />
  )
}

function PopoverHarness() {
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <div>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        색상 열기
      </button>
      <Popover
        isOpen={open}
        onOpenChange={setOpen}
        triggerRef={triggerRef}
        aria-label="색상 설정"
      >
        <button type="button" onClick={() => setOpen(false)}>
          확인
        </button>
      </Popover>
    </div>
  )
}

function ScrollAreaHarness({
  viewportRef,
}: {
  viewportRef: RefObject<HTMLDivElement | null>
}) {
  const [overflowing, setOverflowing] = useState(false)

  return (
    <div style={{ width: "240px" }}>
      <button type="button" onClick={() => setOverflowing((prev) => !prev)}>
        내용 전환
      </button>
      <div style={{ height: "200px" }}>
        <OverlayScrollArea viewportRef={viewportRef}>
          <div style={{ height: overflowing ? "640px" : "80px" }}>스크롤 본문</div>
        </OverlayScrollArea>
      </div>
      <button type="button">하단 기준</button>
    </div>
  )
}

function SurfaceErrorContrastHarness() {
  const popoverTriggerRef = useRef<HTMLButtonElement | null>(null)
  const [popoverOpen, setPopoverOpen] = useState(false)

  return (
    <div>
      <div className="dark-detail-surface">
        <ColorPicker value="#EE5165" hexLabel="다크 HEX" />
      </div>
      <div>
        <ColorPicker value="#EE5165" hexLabel="라이트 HEX" />
      </div>
      <button type="button">포커스 해제</button>
      <button ref={popoverTriggerRef} type="button" onClick={() => setPopoverOpen(true)}>
        다크 팝오버 열기
      </button>
      <Popover
        isOpen={popoverOpen}
        onOpenChange={setPopoverOpen}
        triggerRef={popoverTriggerRef}
        aria-label="다크 색상 설정"
        surface="dark"
      >
        <ColorPicker value="#EE5165" hexLabel="팝오버 HEX" />
        <button type="button">팝오버 포커스 해제</button>
      </Popover>
    </div>
  )
}

function ResponsiveControlsHarness() {
  const [selected, setSelected] = useState(false)
  const [alignment, setAlignment] = useState<Set<string>>(() => new Set(["left"]))
  const [hex, setHex] = useState("#EE5165")

  return (
    <div style={{ width: "232px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <Checkbox label="테두리 표시" isSelected={selected} onChange={setSelected} />
      <ToggleButtonGroup
        aria-label="정렬"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={alignment}
        onSelectionChange={setAlignment}
      >
        <ToggleButtonItem id="left">왼쪽</ToggleButtonItem>
        <ToggleButtonItem id="center">가운데</ToggleButtonItem>
      </ToggleButtonGroup>
      <ColorPicker value={hex} onChange={setHex} presets={responsivePickerPresets} />
      <section aria-label="치수 입력">
        <UnitField variant="underline" unit="px">
          <input aria-label="너비" type="text" defaultValue="120" />
        </UnitField>
      </section>
    </div>
  )
}

function MobileSheetCloseButton({ onFallbackClose }: { onFallbackClose: () => void }) {
  const dismiss = useMobileSheetDismiss() ?? onFallbackClose
  return (
    <button type="button" autoFocus onClick={dismiss}>
      시트 닫기
    </button>
  )
}

function MobileSheetHarness() {
  const [open, setOpen] = useState(false)

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        시트 열기
      </button>
      <MobileSheet className="sheet-recovery-host" isOpen={open} onOpenChange={setOpen}>
        <SheetContent aria-label="테스트 시트">
          <div>
            <h2>시트 제목</h2>
            <MobileSheetCloseButton onFallbackClose={() => setOpen(false)} />
          </div>
        </SheetContent>
      </MobileSheet>
    </div>
  )
}

function TooltipHarness({ onFirstPress }: { onFirstPress?: () => void }) {
  return (
    <div style={{ padding: "80px", display: "flex", gap: "12px", alignItems: "center" }}>
      <button type="button">시작 기준</button>
      <Tooltip label="메모 추가">
        <IconButton aria-label="메모 추가" onPress={onFirstPress}>
          메모
        </IconButton>
      </Tooltip>
      <Tooltip label="전체 보기">
        <IconButton aria-label="전체 보기">
          전체
        </IconButton>
      </Tooltip>
      <Tooltip label="비활성 안내" isDisabled>
        <IconButton aria-label="비활성 버튼">
          비활성
        </IconButton>
      </Tooltip>
      <button type="button">외부 영역</button>
    </div>
  )
}

function triggerTouchCancelRecovery(sheetElement: Element, scroller: HTMLElement) {
  const touchPoint = new Touch({
    identifier: 1,
    target: sheetElement,
    clientX: 195,
    clientY: 500,
  })
  sheetElement.dispatchEvent(new TouchEvent("touchstart", {
    bubbles: true,
    cancelable: true,
    touches: [touchPoint],
    targetTouches: [touchPoint],
    changedTouches: [touchPoint],
  }))
  const scrollDelta = scroller.scrollTop >= sheetScrollOffset ? -sheetScrollOffset : sheetScrollOffset
  scroller.scrollTop += scrollDelta
  sheetElement.dispatchEvent(new TouchEvent("touchcancel", {
    bubbles: true,
    cancelable: true,
    touches: [],
    targetTouches: [],
    changedTouches: [touchPoint],
  }))
}

test("Checkbox는 Space 키로 선택 상태를 전환하고 onChange를 호출한다", async () => {
  const handleChange = vi.fn<(selected: boolean) => void>()
  const screen = await render(<CheckboxHarness onChange={handleChange} />)

  try {
    const checkbox = screen.getByRole("checkbox", { name: "배경 투명" })
    await userEvent.tab()
    await expect.element(checkbox).toHaveFocus()
    await expect.element(checkbox).not.toBeChecked()

    await userEvent.keyboard(" ")
    await expect.element(checkbox).toBeChecked()
    expect(handleChange).toHaveBeenLastCalledWith(true)

    await userEvent.keyboard(" ")
    await expect.element(checkbox).not.toBeChecked()
    expect(handleChange).toHaveBeenLastCalledWith(false)
  } finally {
    await screen.unmount()
  }
})

test("ToggleButtonGroup은 단일 선택을 전환하고 좌우 화살표로 포커스를 이동한다", async () => {
  const screen = await render(<ToggleGroupHarness />)

  try {
    const left = screen.getByRole("radio", { name: "왼쪽" })
    const center = screen.getByRole("radio", { name: "가운데" })
    const right = screen.getByRole("radio", { name: "오른쪽" })

    await expect.element(left).toHaveAttribute("aria-checked", "true")
    await center.click()
    await expect.element(center).toHaveAttribute("aria-checked", "true")
    await expect.element(left).toHaveAttribute("aria-checked", "false")

    await userEvent.keyboard("{ArrowRight}")
    await expect.element(right).toHaveFocus()

    await userEvent.keyboard("{ArrowLeft}")
    await expect.element(center).toHaveFocus()

    await userEvent.keyboard("{ArrowLeft}")
    await expect.element(left).toHaveFocus()
  } finally {
    await screen.unmount()
  }
})

test("ColorPicker는 추천 색상, HEX 검증, 키보드 슬라이더 조작을 동기화한다", async () => {
  const onChange = vi.fn<(hex: string) => void>()
  const onChangeEnd = vi.fn<(hex: string) => void>()
  const screen = await render(<ColorPickerHarness onChange={onChange} onChangeEnd={onChangeEnd} />)

  try {
    const hexInput = screen.getByRole("textbox", { name: "HEX" })
    await expect.element(hexInput).toHaveValue("#EE5165")

    const swatchOptions = screen.getByRole("listbox", { name: "추천 색상" }).getByRole("option")
    await swatchOptions.nth(1).click()
    await expect.element(hexInput).toHaveValue("#2563EB")
    expect(onChange).toHaveBeenLastCalledWith("#2563EB")
    expect(onChangeEnd).toHaveBeenLastCalledWith("#2563EB")

    await hexInput.click()
    await userEvent.clear(hexInput)
    await userEvent.type(hexInput, "#1A2B3C")
    await expect.element(hexInput).toHaveValue("#1A2B3C")
    await expect.element(hexInput).not.toHaveAttribute("aria-invalid", "true")
    expect(onChangeEnd).toHaveBeenLastCalledWith("#1A2B3C")

    await userEvent.clear(hexInput)
    await userEvent.type(hexInput, "#ZZZZZZ")
    await expect.element(hexInput).toHaveAttribute("aria-invalid", "true")

    await userEvent.clear(hexInput)
    await userEvent.type(hexInput, "#2563EB")
    await expect.element(hexInput).not.toHaveAttribute("aria-invalid", "true")

    onChange.mockClear()
    onChangeEnd.mockClear()

    const hueSlider = screen.getByRole("slider", { name: "색상", exact: true })
    await userEvent.tab({ shift: true })
    await expect.element(hueSlider).toHaveFocus()
    await userEvent.keyboard("{ArrowRight}")

    await expect.element(hexInput).not.toHaveValue("#2563EB")
    expect(onChange).toHaveBeenCalled()
    expect(onChangeEnd).toHaveBeenCalled()
    const latestHex = onChangeEnd.mock.calls.at(-1)?.[0]
    expect(latestHex).toBeTruthy()
    if (latestHex) {
      await expect.element(hexInput).toHaveValue(latestHex)
    }
  } finally {
    await screen.unmount()
  }
})

test("Popover는 트리거로 열리고 Escape로 닫히며 트리거로 포커스를 복원한다", async () => {
  const screen = await render(<PopoverHarness />)

  try {
    const trigger = screen.getByRole("button", { name: "색상 열기" })
    await trigger.click()

    const dialog = page.getByRole("dialog", { name: "색상 설정" })
    await expect.element(dialog).toBeVisible()

    await userEvent.keyboard("{Escape}")
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  } finally {
    await screen.unmount()
  }
})

test("OverlayScrollArea는 오버플로우 전환 시 뷰포트 너비를 유지하고 썸 드래그로 스크롤한다", async () => {
  const viewportRef = createRef<HTMLDivElement>()
  const screen = await render(<ScrollAreaHarness viewportRef={viewportRef} />)

  try {
    const toggleButton = screen.getByRole("button", { name: "내용 전환" })
    const bottomAnchor = screen.getByRole("button", { name: "하단 기준" })
    const scrollbar = screen.getByRole("scrollbar", { name: "스크롤바" })

    await expect.element(scrollbar).not.toBeInTheDocument()
    const viewport = viewportRef.current
    expect(viewport).not.toBeNull()
    const initialWidth = viewport ? viewport.clientWidth : 0
    expect(initialWidth).toBeGreaterThan(0)

    await toggleButton.click()
    await expect.element(scrollbar).toBeVisible()
    expect(viewportRef.current ? viewportRef.current.clientWidth : -1).toBe(initialWidth)
    expect(viewportRef.current ? viewportRef.current.scrollTop : -1).toBe(0)

    await userEvent.dragAndDrop(scrollbar, bottomAnchor)

    await expect.poll(() => (viewportRef.current ? viewportRef.current.scrollTop : 0)).toBeGreaterThan(0)
    expect(viewportRef.current ? viewportRef.current.clientWidth : -1).toBe(initialWidth)
  } finally {
    await screen.unmount()
  }
})

test("ColorPicker는 무채색으로 전환한 뒤 채도와 명도를 다시 조작해도 기존 Hue를 유지한다", async () => {
  const onChange = vi.fn<(hex: string) => void>()
  const onChangeEnd = vi.fn<(hex: string) => void>()
  const screen = await render(
    <ColorPickerHarness
      initialHex={initialChromaticHex}
      onChange={onChange}
      onChangeEnd={onChangeEnd}
    />,
  )

  try {
    const hexInput = screen.getByRole("textbox", { name: "HEX" })
    const hueSlider = screen.getByRole("slider", { name: "색상", exact: true })
    const colorArea = screen.getByRole("group", { name: colorAreaNamePattern })

    await expect.element(hexInput).toHaveValue(initialChromaticHex)
    const initialHue = Number(readInputValue(hueSlider.element()))
    expect(initialHue).toBeGreaterThanOrEqual(minimumExpectedBlueHue)
    expect(initialHue).toBeLessThanOrEqual(maximumExpectedBlueHue)

    await hexInput.click()
    await userEvent.clear(hexInput)
    await userEvent.type(hexInput, "#000000")
    await expect.element(hexInput).toHaveValue("#000000")
    expect(Number(readInputValue(hueSlider.element()))).toBe(initialHue)

    await colorArea.click()
    await expect.element(hexInput).not.toHaveValue("#000000")
    const hueAfterBlack = Number(readInputValue(hueSlider.element()))
    expect(hueAfterBlack).not.toBe(0)
    expect(hueAfterBlack).toBe(initialHue)
    const blackRecoveryChannels = hexChannels(readInputValue(hexInput.element()))
    expect(blackRecoveryChannels).toBeDefined()
    if (blackRecoveryChannels) {
      expect(blackRecoveryChannels[2]).toBeGreaterThan(blackRecoveryChannels[0])
    }

    await hexInput.click()
    await userEvent.clear(hexInput)
    await userEvent.type(hexInput, "#FFFFFF")
    await expect.element(hexInput).toHaveValue("#FFFFFF")
    expect(Number(readInputValue(hueSlider.element()))).toBe(initialHue)

    await colorArea.click()
    await expect.element(hexInput).not.toHaveValue("#FFFFFF")
    const hueAfterWhite = Number(readInputValue(hueSlider.element()))
    expect(hueAfterWhite).not.toBe(0)
    expect(hueAfterWhite).toBe(initialHue)
    const whiteRecoveryChannels = hexChannels(readInputValue(hexInput.element()))
    expect(whiteRecoveryChannels).toBeDefined()
    if (whiteRecoveryChannels) {
      expect(whiteRecoveryChannels[2]).toBeGreaterThan(whiteRecoveryChannels[0])
    }
  } finally {
    await screen.unmount()
  }
})

test("ColorPicker는 프리셋 스와치 클릭 시 onChange와 onChangeEnd를 정규화된 HEX 색상으로 모두 호출한다", async () => {
  const events: Array<{ type: "change" | "changeEnd"; hex: string }> = []
  const onChange = vi.fn<(hex: string) => void>((hex) => {
    events.push({ type: "change", hex })
  })
  const onChangeEnd = vi.fn<(hex: string) => void>((hex) => {
    events.push({ type: "changeEnd", hex })
  })
  const screen = await render(
    <ColorPickerHarness
      initialHex="#ee5165"
      presets={["#ee5165", "#2563eb", "#0f8"]}
      onChange={onChange}
      onChangeEnd={onChangeEnd}
    />,
  )

  try {
    const hexInput = screen.getByRole("textbox", { name: "HEX" })
    const swatchOptions = screen.getByRole("listbox", { name: "추천 색상" }).getByRole("option")

    await expect.element(hexInput).toHaveValue("#EE5165")

    await swatchOptions.nth(1).click()
    await expect.element(hexInput).toHaveValue("#2563EB")
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChangeEnd).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith("#2563EB")
    expect(onChangeEnd).toHaveBeenLastCalledWith("#2563EB")
    expect(events).toEqual([
      { type: "change", hex: "#2563EB" },
      { type: "changeEnd", hex: "#2563EB" },
    ])

    events.length = 0
    onChange.mockClear()
    onChangeEnd.mockClear()

    await swatchOptions.nth(2).click()
    await expect.element(hexInput).toHaveValue("#00FF88")
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChangeEnd).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith("#00FF88")
    expect(onChangeEnd).toHaveBeenLastCalledWith("#00FF88")
    expect(events).toEqual([
      { type: "change", hex: "#00FF88" },
      { type: "changeEnd", hex: "#00FF88" },
    ])
  } finally {
    await screen.unmount()
  }
})

test("다크 표면에서는 WCAG AA 이상의 밝은 오류 색상을 적용하고 라이트 표면에서는 어두운 적색을 유지한다", async () => {
  const screen = await render(<SurfaceErrorContrastHarness />)

  try {
    const darkInput = screen.getByRole("textbox", { name: "다크 HEX" })
    const lightInput = screen.getByRole("textbox", { name: "라이트 HEX" })
    const blurButton = screen.getByRole("button", { name: "포커스 해제" })

    await darkInput.click()
    await userEvent.clear(darkInput)
    await userEvent.type(darkInput, "#ZZZZZZ")
    await expect.element(darkInput).toHaveAttribute("aria-invalid", "true")

    await lightInput.click()
    await userEvent.clear(lightInput)
    await userEvent.type(lightInput, "#ZZZZZZ")
    await expect.element(lightInput).toHaveAttribute("aria-invalid", "true")

    await blurButton.click()

    const darkErrorColor = getComputedStyle(darkInput.element()).borderBottomColor
    const lightErrorColor = getComputedStyle(lightInput.element()).borderBottomColor

    expect(lightErrorColor).toBe(lightSurfaceErrorRgb)
    expect(darkErrorColor).not.toBe(lightErrorColor)
    expect(contrastAgainstDarkSurface(darkErrorColor)).toBeGreaterThanOrEqual(wcagAaMinimumContrast)

    const openPopoverButton = screen.getByRole("button", { name: "다크 팝오버 열기" })
    await openPopoverButton.click()

    const dialog = page.getByRole("dialog", { name: "다크 색상 설정" })
    await expect.element(dialog).toBeVisible()

    const popoverInput = dialog.getByRole("textbox", { name: "팝오버 HEX" })
    const popoverBlurButton = dialog.getByRole("button", { name: "팝오버 포커스 해제" })

    await popoverInput.click()
    await userEvent.clear(popoverInput)
    await userEvent.type(popoverInput, "#ZZZZZZ")
    await expect.element(popoverInput).toHaveAttribute("aria-invalid", "true")
    await popoverBlurButton.click()

    const popoverErrorColor = getComputedStyle(popoverInput.element()).borderBottomColor
    expect(contrastAgainstDarkSurface(popoverErrorColor)).toBeGreaterThanOrEqual(
      wcagAaMinimumContrast,
    )
  } finally {
    await screen.unmount()
  }
})

test("공용 컨트롤은 데스크톱 뷰포트에서 포인터 규격을 유지하고 48rem 이하 뷰포트에서 44px 이상으로 전환한다", async () => {
  const initialWidth = window.innerWidth
  const initialHeight = window.innerHeight
  let screen: Awaited<ReturnType<typeof render>> | null = null

  try {
    await page.viewport(desktopViewportWidth, desktopViewportHeight)
    screen = await render(<ResponsiveControlsHarness />)

    const checkbox = screen.getByRole("checkbox", { name: "테두리 표시" })
    const toggleItem = screen.getByRole("radio", { name: "왼쪽" })
    const swatchOption = screen.getByRole("listbox", { name: "추천 색상" }).getByRole("option").first()
    const hexInput = screen.getByRole("textbox", { name: "HEX" })
    const unitField = screen.getByRole("region", { name: "치수 입력" }).getByRole("group")

    const controls = [checkbox, toggleItem, swatchOption, hexInput, unitField]

    for (const control of controls) {
      await expect.poll(() => readElementHeight(control.element())).toBeGreaterThanOrEqual(
        minimumDesktopControlHeight,
      )
      await expect.poll(() => readElementHeight(control.element())).toBeLessThanOrEqual(
        maximumDesktopControlHeight,
      )
    }

    await page.viewport(compactViewportWidth, compactViewportHeight)

    for (const control of controls) {
      await expect.poll(() => readElementHeight(control.element())).toBeGreaterThanOrEqual(
        minimumTouchControlHeight,
      )
    }
  } finally {
    if (screen) {
      await screen.unmount()
    }
    await page.viewport(initialWidth, initialHeight)
  }
})

test("MobileSheet는 touchcancel 복구 중 Escape와 닫기 버튼 요청을 정상 종료하고 다시 열어도 활성화된다", async () => {
  const initialWidth = window.innerWidth
  const initialHeight = window.innerHeight
  let screen: Awaited<ReturnType<typeof render>> | null = null

  try {
    document.documentElement.style.setProperty("--sheet-resting-height", sheetRestingHeight)
    await page.viewport(compactViewportWidth, compactViewportHeight)
    screen = await render(<MobileSheetHarness />)

    const openButton = screen.getByRole("button", { name: "시트 열기", exact: true })
    const dialog = page.getByRole("dialog", { name: "테스트 시트", exact: true })
    const sheetRegion = page.getByRole("region", { name: "하단 시트", exact: true })
    const closeButton = dialog.getByRole("button", { name: "시트 닫기", exact: true })

    async function waitForSettledScroller() {
      await expect.element(dialog).toBeVisible()
      await expect.element(sheetRegion).toBeVisible()
      await expect.poll(() => document.querySelector<HTMLElement>("[data-sheet-scroll]")?.scrollTop ?? 0)
        .toBeGreaterThan(0)
      await expect.poll(() => document.querySelector("[data-sheet-scroll]")?.hasAttribute("data-entering") ?? true)
        .toBe(false)
      const scroller = document.querySelector<HTMLElement>("[data-sheet-scroll]")
      expect(scroller).not.toBeNull()
      if (!scroller) throw new Error("Sheet scroll container is unavailable")
      return scroller
    }

    await openButton.click()
    const firstScroller = await waitForSettledScroller()
    triggerTouchCancelRecovery(sheetRegion.element(), firstScroller)
    closeButton.element().dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }))
    await expect.element(dialog).not.toBeInTheDocument()

    await openButton.click()
    const secondScroller = await waitForSettledScroller()
    await expect.element(closeButton).toBeVisible()
    triggerTouchCancelRecovery(sheetRegion.element(), secondScroller)
    const closeElement = closeButton.element()
    expect(closeElement).toBeInstanceOf(HTMLElement)
    if (closeElement instanceof HTMLElement) closeElement.click()
    await expect.element(dialog).not.toBeInTheDocument()

    await openButton.click()
    await waitForSettledScroller()
    await expect.element(closeButton).toBeVisible()
  } finally {
    if (screen) {
      await screen.unmount()
    }
    document.documentElement.style.removeProperty("--sheet-resting-height")
    await page.viewport(initialWidth, initialHeight)
  }
})

test("다크 표면 내부에서 열린 Choice 팝오버는 불투명 라이트 표면 배경과 대비 텍스트를 유지한다", async () => {
  const screen = await render(<DarkSurfaceChoiceHarness />)

  try {
    const trigger = screen.getByRole("button", { name: /정렬 기준/ })
    await trigger.click()

    const listbox = page.getByRole("listbox", { name: "정렬 기준" })
    await expect.element(listbox).toBeVisible()

    const popover = document.querySelector<HTMLElement>('[data-trigger="Select"]')
    expect(popover).not.toBeNull()
    if (!popover) throw new Error("Select popover is unavailable")

    const popoverBackground = getComputedStyle(popover).backgroundColor
    expect(popoverBackground).toBe(lightPanelSurfaceRgb)

    const option = listbox.getByRole("option", { name: "생성 날짜순", exact: true })
    await expect.element(option).toBeVisible()
    const optionColor = getComputedStyle(option.element()).color
    expect(contrastBetweenRgb(optionColor, popoverBackground)).toBeGreaterThanOrEqual(
      wcagAaMinimumContrast,
    )
  } finally {
    await screen.unmount()
  }
})

test("BlobImage는 유효 Blob 교체 시 기존 src를 비우지 않고 새 URL로 전환하며 손상된 Blob에서 onError를 호출한다", async () => {
  const firstBlob = await createValidPngBlob("#ee5165")
  const secondBlob = await createValidPngBlob("#2563eb")
  const corruptedBlob = new Blob([new Uint8Array([0, 1, 2, 3])], { type: "image/png" })
  const onError = vi.fn<() => void>()
  const screen = await render(<BlobImageHarness original={firstBlob} onError={onError} />)
  const originalDecode = HTMLImageElement.prototype.decode
  let observer: MutationObserver | null = null

  try {
    const imageLocator = screen.getByRole("img", { name: "카드 미리보기", exact: true })
    await expect.element(imageLocator).toBeVisible()
    const imageElement = imageLocator.element()
    expect(imageElement).toBeInstanceOf(HTMLImageElement)
    if (!(imageElement instanceof HTMLImageElement)) {
      throw new Error("BlobImage element is unavailable")
    }

    await expect.poll(() => imageElement.naturalWidth).toBeGreaterThan(0)
    const firstSrc = imageElement.getAttribute("src")
    expect(firstSrc).toBeTruthy()
    expect(firstSrc?.startsWith("blob:")).toBe(true)

    const observedSrcs: Array<string | null> = []
    observer = new MutationObserver(() => {
      observedSrcs.push(imageElement.getAttribute("src"))
    })
    observer.observe(imageElement, { attributes: true, attributeFilter: ["src"] })

    let releaseDecode: () => void = () => undefined
    let offDomDecodePending = false
    const decodeGate = new Promise<void>((resolve) => {
      releaseDecode = resolve
    })
    HTMLImageElement.prototype.decode = async function () {
      if (this !== imageElement) {
        offDomDecodePending = true
        await decodeGate
      }
      return originalDecode.call(this)
    }

    await screen.rerender(<BlobImageHarness original={secondBlob} onError={onError} />)
    await expect.poll(() => offDomDecodePending).toBe(true)
    expect(imageElement.getAttribute("src")).toBe(firstSrc)

    releaseDecode()
    await expect.poll(() => imageElement.getAttribute("src")).not.toBe(firstSrc)
    const secondSrc = imageElement.getAttribute("src")
    expect(secondSrc?.startsWith("blob:")).toBe(true)
    await expect.poll(() => imageElement.naturalWidth).toBeGreaterThan(0)

    observer.disconnect()
    observer = null
    expect(observedSrcs.length).toBeGreaterThan(0)
    expect(observedSrcs.every((value) => (value !== null) && (value.length > 0))).toBe(true)
    expect(onError).not.toHaveBeenCalled()

    HTMLImageElement.prototype.decode = originalDecode
    await screen.rerender(<BlobImageHarness original={corruptedBlob} onError={onError} />)
    await expect.poll(() => onError.mock.calls.length).toBeGreaterThanOrEqual(1)
  } finally {
    observer?.disconnect()
    HTMLImageElement.prototype.decode = originalDecode
    await screen.unmount()
  }
})

test("Tooltip은 350ms 호버 지연 후 간결한 다크 표면과 적정 이격 간격 및 WCAG AA 대비로 표시한다", async () => {
  const screen = await render(<TooltipHarness />)

  try {
    const firstButton = screen.getByRole("button", { name: "메모 추가", exact: true })
    const outsideButton = screen.getByRole("button", { name: "외부 영역", exact: true })
    const firstTooltip = page.getByRole("tooltip", { name: "메모 추가", exact: true })

    await userEvent.hover(outsideButton)
    await wait(tooltipCooldownMs)

    await userEvent.hover(firstButton)
    await wait(tooltipEarlyCheckMs)
    await expect.element(firstTooltip, { timeout: tooltipEarlyAbsenceTimeoutMs }).not.toBeInTheDocument()
    await expect.element(firstTooltip, { timeout: tooltipHoverVisibleTimeoutMs }).toBeVisible()

    const tooltipElement = firstTooltip.element()
    expect(readElementHeight(tooltipElement)).toBeLessThanOrEqual(maximumTooltipHeight)

    await expect.poll(async () => {
      const [triggerRect, tooltipRect] = await Promise.all([
        readObservedBounds(firstButton.element()),
        readObservedBounds(tooltipElement),
      ])
      return rectEdgeGap(triggerRect, tooltipRect)
    }).toBeGreaterThanOrEqual(minimumTooltipOffset)

    const tooltipStyle = getComputedStyle(tooltipElement)
    expect(readColorAlpha(tooltipStyle.backgroundColor)).toBe(1)
    const backgroundChannels = parseRgbChannels(tooltipStyle.backgroundColor)
    expect(
      relativeLuminance(backgroundChannels[0], backgroundChannels[1], backgroundChannels[2]),
    ).toBeLessThan(darkTooltipMaxLuminance)
    expect(tooltipStyle.borderTopWidth).toBe(tooltipBorderWidth)
    expect(tooltipStyle.boxShadow).not.toBe("none")
    expect(tooltipStyle.fontSize).toBe(tooltipFontSize)
    expect(
      contrastBetweenRgb(tooltipStyle.color, tooltipStyle.backgroundColor),
    ).toBeGreaterThanOrEqual(wcagAaMinimumContrast)

    await userEvent.hover(outsideButton)
  } finally {
    await screen.unmount()
  }
})

test("Tooltip은 인접 버튼 즉시 전환, 클릭 해제, 키보드 포커스와 Escape 해제, 비활성화와 터치 억제를 처리한다", async () => {
  const onFirstPress = vi.fn<() => void>()
  const screen = await render(<TooltipHarness onFirstPress={onFirstPress} />)

  try {
    const leadingButton = screen.getByRole("button", { name: "시작 기준", exact: true })
    const firstButton = screen.getByRole("button", { name: "메모 추가", exact: true })
    const secondButton = screen.getByRole("button", { name: "전체 보기", exact: true })
    const disabledButton = screen.getByRole("button", { name: "비활성 버튼", exact: true })
    const outsideButton = screen.getByRole("button", { name: "외부 영역", exact: true })
    const firstTooltip = page.getByRole("tooltip", { name: "메모 추가", exact: true })
    const secondTooltip = page.getByRole("tooltip", { name: "전체 보기", exact: true })
    const anyTooltip = page.getByRole("tooltip")

    await userEvent.hover(outsideButton)
    await wait(tooltipCooldownMs)

    await userEvent.hover(firstButton)
    await expect.element(firstTooltip, { timeout: tooltipHoverWaitTimeoutMs }).toBeVisible()

    await userEvent.hover(secondButton)
    await expect.element(secondTooltip, { timeout: tooltipWarmupSwitchTimeoutMs }).toBeVisible()
    await expect.element(firstTooltip, { timeout: tooltipImmediateDismissTimeoutMs }).not.toBeInTheDocument()

    await userEvent.hover(firstButton)
    await expect.element(firstTooltip, { timeout: tooltipWarmupSwitchTimeoutMs }).toBeVisible()

    await firstButton.click()
    expect(onFirstPress).toHaveBeenCalledTimes(1)
    await expect.element(anyTooltip, { timeout: tooltipImmediateDismissTimeoutMs }).not.toBeInTheDocument()

    await leadingButton.click()
    await userEvent.hover(outsideButton)
    await wait(tooltipCooldownMs)

    await userEvent.tab()
    await expect.element(firstButton).toHaveFocus()
    await expect.element(firstTooltip, { timeout: tooltipImmediateOpenTimeoutMs }).toBeVisible()

    await userEvent.keyboard("{Escape}")
    await expect.element(anyTooltip, { timeout: tooltipImmediateDismissTimeoutMs }).not.toBeInTheDocument()

    await userEvent.hover(disabledButton)
    await wait(tooltipAfterDelayWaitMs)
    await expect.element(anyTooltip, { timeout: tooltipEarlyAbsenceTimeoutMs }).not.toBeInTheDocument()

    await secondButton.click()
    await userEvent.hover(outsideButton)
    await expect.element(anyTooltip, { timeout: tooltipCooldownMs }).not.toBeInTheDocument()
    await userEvent.tab()
    await expect.element(disabledButton).toHaveFocus()
    await wait(tooltipEarlyCheckMs)
    await expect.element(anyTooltip, { timeout: tooltipEarlyAbsenceTimeoutMs }).not.toBeInTheDocument()

    await outsideButton.click()
    await userEvent.hover(outsideButton)
    await wait(tooltipCooldownMs)

    const touchTarget = firstButton.element()
    touchTarget.dispatchEvent(new PointerEvent("pointerover", {
      bubbles: true,
      pointerType: "touch",
      isPrimary: true,
      pointerId: touchPointerId,
    }))
    touchTarget.dispatchEvent(new PointerEvent("pointerenter", {
      bubbles: false,
      pointerType: "touch",
      isPrimary: true,
      pointerId: touchPointerId,
    }))
    touchTarget.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      pointerType: "touch",
      isPrimary: true,
      pointerId: touchPointerId,
    }))
    touchTarget.dispatchEvent(new PointerEvent("pointerup", {
      bubbles: true,
      cancelable: true,
      pointerType: "touch",
      isPrimary: true,
      pointerId: touchPointerId,
    }))
    await wait(tooltipAfterDelayWaitMs)
    await expect.element(anyTooltip, { timeout: tooltipEarlyAbsenceTimeoutMs }).not.toBeInTheDocument()
    touchTarget.dispatchEvent(new PointerEvent("pointerleave", {
      bubbles: false,
      pointerType: "touch",
      isPrimary: true,
      pointerId: touchPointerId,
    }))
  } finally {
    await screen.unmount()
  }
})
