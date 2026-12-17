import { expect, test, vi } from "vitest"
import { page } from "vitest/browser"
import { render } from "vitest-browser-react"

import "@/shared/styles/index.css"
import { createMemoText, type Memo, type MemoUpdate } from "@/entities/project"
import {
  EditPlacementProvider,
  GroupDetail,
  ImageDetail,
  MemoDetail,
  MemoField,
  MemoMarkdownMirror,
  MemoSession,
  observeMemoCaret,
  SaveMemoProvider,
  useMemoSession,
  type EditPlacement,
  type MemoCaretLine,
  type SaveMemo,
} from "@/features/edit-project"
import { UnitField } from "@/shared/ui"

import { buildAsset, buildDetachedMemo, buildGroup, buildPlacement } from "../../support/project-document.ts"

const emptyMemoUpdates: readonly MemoUpdate[] = []
const saveMemoStub: SaveMemo = async () => {}

function createEditPlacementStub(): EditPlacement {
  return {
    addImages: async () => ({ lastAddedId: undefined, failedNames: [] }),
    updateQuality: async () => {},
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

type MemoDetailHarnessProps = {
  memo: Memo
  mobile: boolean
  onDelete?: () => Promise<boolean>
}

function MemoDetailHarness({ memo, mobile, onDelete = async () => true }: MemoDetailHarnessProps) {
  const { session } = useMemoSession(emptyMemoUpdates)

  return (
    <SaveMemoProvider save={saveMemoStub}>
      <MemoSession value={session}>
        <MemoDetail
          memo={memo}
          mobile={mobile}
          savedUpdates={emptyMemoUpdates}
          onSaveFontSize={async () => {}}
          onSaveBackgroundColor={async () => {}}
          onDelete={onDelete}
        />
      </MemoSession>
    </SaveMemoProvider>
  )
}

function expectUnderlineOnlyFocus(inputElement: Element, groupElement: Element) {
  const inputStyle = getComputedStyle(inputElement)
  const groupStyle = getComputedStyle(groupElement)
  expect(inputStyle.outlineStyle).toBe("none")
  expect(groupStyle.outlineStyle).toBe("none")
  expect(groupStyle.borderTopStyle).toBe("none")
  expect(groupStyle.borderLeftStyle).toBe("none")
  expect(groupStyle.borderRightStyle).toBe("none")
  expect(groupStyle.borderBottomStyle).toBe("solid")
  expect(groupStyle.borderBottomWidth).toBe("1px")
}

function createMemoUpdate(memoId: string, body: string): MemoUpdate {
  const text = createMemoText()
  try {
    text.replace(0, 0, body)
    return {
      memoId,
      updateId: `update-${memoId}`,
      payload: text.takeUpdate() ?? new Uint8Array(),
    }
  } finally {
    text.destroy()
  }
}

type MemoFieldHarnessProps = {
  memoId: string
  savedUpdates: readonly MemoUpdate[]
  width: number
  height: number
  fontSize?: number
}

function MemoFieldHarness({
  memoId,
  savedUpdates,
  width,
  height,
  fontSize = 16,
}: MemoFieldHarnessProps) {
  const { session } = useMemoSession(savedUpdates)

  return (
    <SaveMemoProvider save={saveMemoStub}>
      <MemoSession value={session}>
        <div style={{ width, height }}>
          <MemoField
            memoId={memoId}
            fontSize={fontSize}
            savedUpdates={savedUpdates}
            surfaceMode="canvas"
            autoFocus={false}
          />
        </div>
      </MemoSession>
    </SaveMemoProvider>
  )
}

test("MemoMarkdownMirror는 400 메트릭을 고정하고 시각 굵기와 줄바꿈 일치로 커서 어긋남을 방지한다", async () => {
  const codeSurfaceColor = "rgb(236, 232, 224)"
  const sampleText = "# 제목 줄\n본문 **강조** `코드`"
  const screen = await render(
    <div>
      <div style={{ width: 220 }}>
        <MemoMarkdownMirror
          value={sampleText}
          fontSize={16}
          syntaxMarkerColor="rgba(33, 29, 32, 0.45)"
          codeSurfaceColor={codeSurfaceColor}
        />
      </div>
      <div aria-label="일반 폭 기준" style={{ fontSize: 16, fontWeight: 400, fontStyle: "normal" }}>
        <span>제목 줄</span>
        <span>**강조**</span>
      </div>
    </div>,
  )

  try {
    const headingMarkerLocator = screen.getByText("# ", { exact: true })
    const headingTextLocator = screen.getByText("제목 줄", { exact: true }).nth(0)
    const plainHeadingReference = screen.getByText("제목 줄", { exact: true }).nth(1)
    const plainTextLocator = screen.getByText("본문", { exact: true })
    const strongTokenLocator = screen.getByText("**강조**", { exact: true }).nth(0)
    const plainStrongReference = screen.getByText("**강조**", { exact: true }).nth(1)
    const codeTokenLocator = screen.getByText("`코드`", { exact: true })

    await expect.element(headingMarkerLocator).toBeInTheDocument()
    await expect.element(headingTextLocator).toBeInTheDocument()
    await expect.element(plainTextLocator).toBeInTheDocument()
    await expect.element(strongTokenLocator).toBeInTheDocument()
    await expect.element(codeTokenLocator).toBeInTheDocument()

    const headingMarker = headingMarkerLocator.element() as HTMLElement
    const headingText = headingTextLocator.element() as HTMLElement
    const plainHeadingRef = plainHeadingReference.element() as HTMLElement
    const plainText = plainTextLocator.element() as HTMLElement
    const strongToken = strongTokenLocator.element() as HTMLElement
    const plainStrongRef = plainStrongReference.element() as HTMLElement
    const codeToken = codeTokenLocator.element() as HTMLElement

    const plainStyle = getComputedStyle(plainText)
    const headingMarkerStyle = getComputedStyle(headingMarker)
    const headingTextStyle = getComputedStyle(headingText)
    expect(plainStyle.fontSize).toBe("16px")
    expect(plainStyle.fontWeight).toBe("400")
    expect(plainStyle.textShadow).toBe("none")

    expect(headingMarkerStyle.fontSize).toBe("16px")
    expect(headingMarkerStyle.fontWeight).toBe("400")
    expect(headingMarkerStyle.fontStyle).toBe("normal")
    expect(headingMarkerStyle.textShadow).not.toBe("none")

    expect(headingTextStyle.fontSize).toBe("16px")
    expect(headingTextStyle.fontSize).toBe(plainStyle.fontSize)
    expect(headingTextStyle.fontWeight).toBe("400")
    expect(headingTextStyle.fontStyle).toBe("normal")
    expect(headingTextStyle.textShadow).not.toBe("none")
    expect(headingText.offsetWidth).toBe(plainHeadingRef.offsetWidth)

    expect(strongToken.textContent).toBe("**강조**")
    const strongStyle = getComputedStyle(strongToken)
    expect(strongStyle.fontStyle).toBe("normal")
    expect(strongStyle.fontWeight).toBe("400")
    expect(strongStyle.textShadow).not.toBe("none")
    expect(strongToken.offsetWidth).toBe(plainStrongRef.offsetWidth)

    expect(codeToken.textContent).toBe("`코드`")
    const codeStyle = getComputedStyle(codeToken)
    expect(codeStyle.backgroundColor).toBe(codeSurfaceColor)
    expect(codeStyle.fontStyle).toBe("normal")
  } finally {
    await screen.unmount()
  }

  const wrappedMarkdown = "# 제목이 좁은 폭에서 자동으로 줄바꿈되는 문장\n**강조된 긴 텍스트가 일반 텍스트와 동일하게 줄바꿈되는지 확인**"
  const wrapScreen = await render(
    <div>
      <MemoFieldHarness
        memoId="memo-wrap"
        savedUpdates={[createMemoUpdate("memo-wrap", wrappedMarkdown)]}
        width={136}
        height={60}
      />
      <div
        role="region"
        aria-label="일반 줄바꿈 기준"
        style={{
          width: 136,
          fontFamily: "var(--memo-font-family)",
          fontSize: 16,
          lineHeight: "var(--memo-line-height)",
          fontWeight: 400,
          letterSpacing: "normal",
          whiteSpace: "pre-wrap",
          overflowWrap: "break-word",
          wordBreak: "break-word",
        }}
      >
        {wrappedMarkdown}
      </div>
    </div>,
  )

  try {
    const textarea = wrapScreen.getByRole("textbox", { name: "메모", exact: true }).element() as HTMLTextAreaElement
    const reference = wrapScreen.getByRole("region", { name: "일반 줄바꿈 기준", exact: true }).element() as HTMLElement
    expect(textarea.value).toBe(wrappedMarkdown)
    expect(getComputedStyle(textarea).fontWeight).toBe("400")
    expect(Math.abs(textarea.scrollHeight - reference.scrollHeight)).toBeLessThanOrEqual(1)
  } finally {
    await wrapScreen.unmount()
  }
})

test("긴 메모가 오버레이 스크롤 컨테이너에서 스크롤된 상태에서도 observeMemoCaret이 scrollTop을 반영한 Y 좌표를 보고한다", async () => {
  const lines = Array.from({ length: 20 }, (_, index) => `메모 줄 ${String(index + 1).padStart(2, "0")}`)
  const body = lines.join("\n")
  const screen = await render(
    <MemoFieldHarness
      memoId="memo-scroll"
      savedUpdates={[createMemoUpdate("memo-scroll", body)]}
      width={240}
      height={80}
      fontSize={16}
    />,
  )

  let latestCaret: MemoCaretLine | undefined
  let reportCount = 0
  let subscription: { unsubscribe: () => void } | undefined

  try {
    const textarea = screen.getByRole("textbox", { name: "메모", exact: true }).element() as HTMLTextAreaElement
    const scrollbar = screen.getByRole("scrollbar", { name: "스크롤바", exact: true })
    await expect.element(scrollbar).toBeVisible()

    const viewportId = scrollbar.element().getAttribute("aria-controls")
    expect(viewportId).toBeTruthy()
    const viewport = viewportId ? document.getElementById(viewportId) : null
    expect(viewport).not.toBeNull()
    if (!viewport) return

    const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight)
    const targetRow = 9
    const caretOffset = lines.slice(0, targetRow).join("\n").length + 2

    textarea.focus({ preventScroll: true })
    textarea.setSelectionRange(caretOffset, caretOffset)

    subscription = observeMemoCaret(textarea, 1, (line) => {
      latestCaret = line
      reportCount += 1
    })

    const firstScrollTop = lineHeight * 7
    viewport.scrollTop = firstScrollTop
    viewport.dispatchEvent(new Event("scroll"))

    await expect.poll(() => latestCaret?.top).toBeDefined()
    const expectedFirstTop = (targetRow * lineHeight) - firstScrollTop
    const expectedFirstBottom = expectedFirstTop + lineHeight
    expect(Math.abs((latestCaret?.top ?? -1) - expectedFirstTop)).toBeLessThanOrEqual(1)
    expect(Math.abs((latestCaret?.bottom ?? -1) - expectedFirstBottom)).toBeLessThanOrEqual(1)

    const countBeforeSecondScroll = reportCount
    const secondScrollTop = lineHeight * 8
    viewport.scrollTop = secondScrollTop
    viewport.dispatchEvent(new Event("scroll"))

    await expect.poll(() => reportCount).toBeGreaterThan(countBeforeSecondScroll)
    const expectedSecondTop = (targetRow * lineHeight) - secondScrollTop
    const expectedSecondBottom = expectedSecondTop + lineHeight
    expect(Math.abs((latestCaret?.top ?? -1) - expectedSecondTop)).toBeLessThanOrEqual(1)
    expect(Math.abs((latestCaret?.bottom ?? -1) - expectedSecondBottom)).toBeLessThanOrEqual(1)
  } finally {
    subscription?.unsubscribe()
    await screen.unmount()
  }
})

test("데스크톱 ImageDetail은 품질 병렬 숫자 입력을 하단 테두리 전용으로 표시하고 슬라이더, 하단 삭제 버튼과 빈 오류 영역을 렌더링하지 않는다", async () => {
  const hiddenFileName = "hidden-sample-photo.png"
  const original = buildAsset({
    name: hiddenFileName,
    originalWidth: 400,
    originalHeight: 300,
  })
  const placement = buildPlacement({
    assetId: original.id,
    width: 320,
    height: 240,
    registrationOrder: 2,
  })
  const screen = await render(
    <EditPlacementProvider value={createEditPlacementStub()}>
      <ImageDetail
        original={original}
        placement={placement}
        mode="ratio"
        mobile={false}
        deletionPending={false}
        onSaveGeometry={async () => 1}
        onModeChange={() => {}}
        onSaveLabel={async () => {}}
        onSaveBorder={async () => {}}
        onDelete={async () => true}
        qualitySlot={
          <UnitField unit="%" variant="underline">
            <input
              aria-label="JPG 품질 (%)"
              type="number"
              min={0}
              max={100}
              step={1}
              defaultValue={String(placement.quality)}
            />
          </UnitField>
        }
      />
    </EditPlacementProvider>,
  )

  try {
    await expect.element(screen.getByRole("textbox", { name: "이미지 라벨", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("spinbutton", { name: "이미지 너비 (px)", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("spinbutton", { name: "이미지 높이 (px)", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("checkbox", { name: "비율 유지", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("button", { name: "원본 크기로 되돌리기", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("checkbox", { name: "테두리 표시", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("spinbutton", { name: "테두리 굵기", exact: true })).toBeVisible()
    await expect.element(screen.getByRole("button", { name: "테두리 색상", exact: true })).toBeVisible()

    const qualitySection = screen.getByRole("region", { name: "품질", exact: true })
    const opacityInput = qualitySection.getByRole("spinbutton", { name: "불투명도 (%)", exact: true })
    const qualityInput = qualitySection.getByRole("spinbutton", { name: /JPG 품질/ })
    await expect.element(opacityInput).toBeVisible()
    await expect.element(qualityInput).toBeVisible()

    await opacityInput.click()
    await expect.element(opacityInput).toHaveFocus()
    expectUnderlineOnlyFocus(opacityInput.element(), qualitySection.getByRole("group").nth(0).element())

    await qualityInput.click()
    await expect.element(qualityInput).toHaveFocus()
    expectUnderlineOnlyFocus(qualityInput.element(), qualitySection.getByRole("group").nth(1).element())

    await expect.element(qualitySection.getByRole("slider")).not.toBeInTheDocument()
    await expect.element(screen.getByRole("slider")).not.toBeInTheDocument()
    await expect.element(screen.getByRole("button", { name: "객체 삭제", exact: true })).not.toBeInTheDocument()
    await expect.element(screen.getByRole("alert")).not.toBeInTheDocument()

    await expect.element(screen.getByText(hiddenFileName)).not.toBeInTheDocument()
    await expect.element(screen.getByRole("tab")).not.toBeInTheDocument()
    await expect.element(screen.getByRole("switch")).not.toBeInTheDocument()
  } finally {
    await screen.unmount()
  }
})

test("모바일 ImageDetail은 하단 객체 삭제 버튼을 표시하고 클릭 시 onDelete를 호출한다", async () => {
  const original = buildAsset({ originalWidth: 400, originalHeight: 300 })
  const placement = buildPlacement({ assetId: original.id, width: 320, height: 240 })
  const onDelete = vi.fn(async () => true)
  const screen = await render(
    <EditPlacementProvider value={createEditPlacementStub()}>
      <ImageDetail
        original={original}
        placement={placement}
        mode="ratio"
        mobile={true}
        deletionPending={false}
        onSaveGeometry={async () => 1}
        onModeChange={() => {}}
        onSaveLabel={async () => {}}
        onSaveBorder={async () => {}}
        onDelete={onDelete}
      />
    </EditPlacementProvider>,
  )

  try {
    const deleteButton = screen.getByRole("button", { name: "객체 삭제", exact: true })
    await expect.element(deleteButton).toBeVisible()
    await deleteButton.click()
    expect(onDelete).toHaveBeenCalledTimes(1)
  } finally {
    await screen.unmount()
  }
})

test("GroupDetail은 데스크톱에서 하단 삭제 버튼을 제외하고 모바일에서만 삭제 버튼으로 onDelete를 호출한다", async () => {
  const group = buildGroup({ order: 1 })
  const desktopScreen = await render(
    <GroupDetail
      group={group}
      groupOrder={1}
      memberCount={2}
      mobile={false}
      onSaveLabel={async () => {}}
      onSaveBorder={async () => {}}
      onArrange={async () => {}}
      onUngroup={async () => {}}
      onDelete={async () => true}
    />,
  )

  try {
    await expect.element(desktopScreen.getByRole("textbox", { name: "그룹 라벨", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("button", { name: "수평 배치", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("button", { name: "수직 배치", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("checkbox", { name: "테두리 표시", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("spinbutton", { name: "테두리 굵기", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("button", { name: "테두리 색상", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("button", { name: "그룹 해제", exact: true })).toBeVisible()
    await expect.element(desktopScreen.getByRole("button", { name: "그룹 삭제", exact: true })).not.toBeInTheDocument()

    await expect.element(desktopScreen.getByLabelText("불투명도 (%)", { exact: true })).not.toBeInTheDocument()
    await expect.element(desktopScreen.getByRole("slider")).not.toBeInTheDocument()
    await expect.element(desktopScreen.getByRole("alert")).not.toBeInTheDocument()
  } finally {
    await desktopScreen.unmount()
  }

  const onDelete = vi.fn(async () => true)
  const mobileScreen = await render(
    <GroupDetail
      group={group}
      groupOrder={1}
      memberCount={2}
      mobile={true}
      onSaveLabel={async () => {}}
      onSaveBorder={async () => {}}
      onArrange={async () => {}}
      onUngroup={async () => {}}
      onDelete={onDelete}
    />,
  )

  try {
    const deleteButton = mobileScreen.getByRole("button", { name: "그룹 삭제", exact: true })
    await expect.element(deleteButton).toBeVisible()
    await deleteButton.click()
    expect(onDelete).toHaveBeenCalledTimes(1)
  } finally {
    await mobileScreen.unmount()
  }
})

test("MemoDetail은 데스크톱에서 하단 삭제 버튼 없이 스타일을 표시하고 배경색 선택기를 열어도 영역 배경색을 유지하며 모바일에서만 메모 삭제를 호출한다", async () => {
  const memo = buildDetachedMemo()
  const desktopScreen = await render(<MemoDetailHarness memo={memo} mobile={false} />)

  try {
    const styleRegion = desktopScreen.getByRole("region", { name: "스타일", exact: true })
    const colorTrigger = desktopScreen.getByRole("button", { name: "메모 배경색", exact: true })
    const fontSizeInput = desktopScreen.getByRole("spinbutton", { name: "메모 글자 크기 (px)", exact: true })

    await expect.element(styleRegion).toBeVisible()
    await expect.element(colorTrigger).toBeVisible()
    await expect.element(fontSizeInput).toBeVisible()
    await expect.element(desktopScreen.getByRole("button", { name: "메모 삭제", exact: true })).not.toBeInTheDocument()
    await expect.element(desktopScreen.getByRole("alert")).not.toBeInTheDocument()

    const beforeTriggerBackground = getComputedStyle(colorTrigger.element()).backgroundColor
    const beforeRegionBackground = getComputedStyle(styleRegion.element()).backgroundColor

    await colorTrigger.click()

    const colorDialog = page.getByRole("dialog", { name: "메모 배경색", exact: true })
    await expect.element(colorDialog).toBeVisible()
    await expect.element(colorDialog.getByRole("textbox", { name: "HEX", exact: true })).toBeVisible()
    await expect.element(colorTrigger).toHaveAttribute("aria-expanded", "true")

    expect(getComputedStyle(colorTrigger.element()).backgroundColor).toBe(beforeTriggerBackground)
    expect(getComputedStyle(styleRegion.element()).backgroundColor).toBe(beforeRegionBackground)
  } finally {
    await desktopScreen.unmount()
  }

  const onDelete = vi.fn(async () => true)
  const mobileScreen = await render(<MemoDetailHarness memo={memo} mobile={true} onDelete={onDelete} />)

  try {
    const deleteButton = mobileScreen.getByRole("button", { name: "메모 삭제", exact: true })
    await expect.element(deleteButton).toBeVisible()
    await deleteButton.click()
    expect(onDelete).toHaveBeenCalledTimes(1)
  } finally {
    await mobileScreen.unmount()
  }
})
