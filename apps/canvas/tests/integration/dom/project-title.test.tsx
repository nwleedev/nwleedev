import { useState } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, test } from "vitest"

import { ProjectTitle } from "@/features/edit-project"
import { SaveProjectTitleContext } from "@/features/edit-project/composition"

afterEach(cleanup)

test("공백 제목은 제출할 수 없고 저장에 실패한 초안은 그대로 다시 저장할 수 있다", async () => {
  const originalTitle = "여행 사진"
  const updatedTitle = "제주 여행"
  let unavailable = true

  function TitleEditor() {
    const [title, setTitle] = useState(originalTitle)
    const [noticeHost, setNoticeHost] = useState<HTMLDivElement | null>(null)

    async function save(nextTitle: string) {
      if (unavailable) throw new Error("저장소를 사용할 수 없음")
      setTitle(nextTitle)
    }

    return (
      <SaveProjectTitleContext value={save}>
        <ProjectTitle title={title} noticeHost={noticeHost} />
        <div ref={setNoticeHost} />
      </SaveProjectTitleContext>
    )
  }

  const user = userEvent.setup()
  render(<TitleEditor />)
  await user.click(screen.getByRole("button", { name: "프로젝트 제목 수정" }))
  const input = screen.getByRole("textbox", { name: "프로젝트 제목" })
  const confirm = screen.getByRole("button", { name: "제목 변경 완료" })

  await user.clear(input)
  await user.type(input, "   ")
  expect(confirm).toHaveProperty("disabled", true)
  await user.keyboard("{Enter}")
  expect(input).toHaveProperty("value", "   ")

  await user.clear(input)
  await user.type(input, updatedTitle)
  await user.click(confirm)
  const error = await screen.findByRole("alert")
  expect(error.textContent).toContain("제목을 저장하지 못했습니다.")
  expect(input).toHaveProperty("value", updatedTitle)
  expect(confirm).toHaveProperty("disabled", false)

  unavailable = false
  await user.click(confirm)
  expect(await screen.findByRole("heading", { name: updatedTitle })).toBeTruthy()
  expect(screen.queryByRole("alert")).toBeNull()
})
