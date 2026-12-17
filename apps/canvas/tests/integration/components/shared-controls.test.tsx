import { createRef, useRef, useState, type RefObject } from "react"
import { expect, test, vi } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import "@/shared/styles/index.css"
import { Checkbox } from "@/shared/ui/checkbox"
import { ColorPicker } from "@/shared/ui/color-picker"
import { OverlayScrollArea } from "@/shared/ui/overlay-scroll-area"
import { Popover } from "@/shared/ui/popover"
import { ToggleButtonGroup, ToggleButtonItem } from "@/shared/ui/toggle-button-group"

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
  onChange,
  onChangeEnd,
}: {
  onChange: (hex: string) => void
  onChangeEnd: (hex: string) => void
}) {
  const [hex, setHex] = useState("#EE5165")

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
      presets={["#EE5165", "#2563EB", "#10B981"]}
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

    const hueSlider = screen.getByRole("slider", { name: "색상" })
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
