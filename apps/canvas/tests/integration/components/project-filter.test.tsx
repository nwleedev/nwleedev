import { useState } from "react"
import { expect, test } from "vitest"
import { page, userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { defaultCriteria, ProjectFilter } from "@/features/project-filter"
import "@/shared/styles/index.css"

function FilterTrigger() {
  const [criteria, setCriteria] = useState(defaultCriteria)
  return <ProjectFilter applied={criteria} onApply={setCriteria} triggerRef={null} />
}

test("높이가 낮은 화면에서 필터의 검색 입력에 키보드로 도달하고 닫으면 포커스가 돌아온다", async () => {
  await page.viewport(320, 280)
  const screen = await render(<FilterTrigger />)
  const trigger = screen.getByRole("button", { name: "필터", exact: true })

  try {
    await trigger.click()
    const sheet = page.getByRole("dialog", { name: "프로젝트 필터" })
    await expect.element(sheet).toBeVisible()
    const search = sheet.getByRole("searchbox", { name: "프로젝트 이름" })
    await userEvent.tab()
    await userEvent.tab()
    await expect.element(search).toHaveFocus()
    await userEvent.keyboard("Seoul")
    await expect.element(search).toHaveValue("Seoul")
    await userEvent.keyboard("{Escape}")
    await expect.element(sheet).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  } finally {
    await screen.unmount()
  }
})
