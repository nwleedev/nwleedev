import { useState } from "react"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"

import { useColorEdit } from "@/features/edit-project"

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
