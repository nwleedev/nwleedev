import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js"
import { chromium, type BrowserContext, type Page } from "playwright"

const origin = "http://127.0.0.1:5173"
const temporaryRoot = new URL("../../../../temps/", import.meta.url)

async function openProject(t: TestContext, mobile = false) {
  await mkdir(temporaryRoot, { recursive: true })
  const profile = await mkdtemp(fileURLToPath(new URL("canvas-title-", temporaryRoot)))
  t.after(() => rm(profile, { recursive: true, force: true }))
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const context = await chromium.launchPersistentContext(profile, { viewport, hasTouch: mobile })
  const page = context.pages()[0]
  page.setDefaultTimeout(5000)
  await page.goto(origin)
  const create = page.getByRole("button", { name: "새 프로젝트", exact: true })
  if (mobile) await create.tap()
  else await create.click()
  await page.waitForURL("**/projects/*")
  return { context, page, projectUrl: page.url(), projectId: page.url().split("/").at(-1) ?? "" }
}

async function editTitle(page: Page, title: string) {
  const heading = page.getByRole("heading", { name: "제목 없는 프로젝트", exact: true })
  await heading.hover()
  const edit = page.getByRole("button", { name: "프로젝트 제목 수정", exact: true })
  await edit.focus()
  await edit.press("Enter")
  const input = page.getByRole("textbox", { name: "프로젝트 제목", exact: true })
  await input.fill(title)
  await page.getByRole("button", { name: "제목 변경 완료", exact: true }).click()
  await page.getByRole("heading", { name: title, exact: true }).waitFor()
}

async function readSavedTitle(page: Page, projectId: string) {
  return page.evaluate(async (id) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<string | undefined>((resolve, reject) => {
        const request = database.transaction("projects").objectStore("projects").get(id)
        request.onsuccess = () => resolve((request.result as { title?: string } | undefined)?.title)
        request.onerror = () => reject(request.error)
      })
    } finally {
      database.close()
    }
  }, projectId)
}

async function waitForSavedTitle(page: Page, projectId: string, title: string) {
  await page.waitForFunction(async ({ id, expected }) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("canvas")
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise<boolean>((resolve, reject) => {
        const request = database.transaction("projects").objectStore("projects").get(id)
        request.onsuccess = () => resolve(request.result?.title === expected)
        request.onerror = () => reject(request.error)
      })
    } finally {
      database.close()
    }
  }, { id: projectId, expected: title })
}

async function downloadArchive(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "편집용 ZIP 저장", exact: true }).click(),
  ])
  const chunks: Buffer[] = []
  for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk))
  const bytes = Buffer.concat(chunks)
  const reader = new ZipReader(new BlobReader(new Blob([new Uint8Array(bytes)])))
  try {
    const manifest = (await reader.getEntries()).find((entry) => entry.filename === "manifest.json")
    assert.ok(manifest && !manifest.directory)
    const parsed: unknown = JSON.parse(await manifest.getData(new TextWriter()))
    assert.ok(parsed && typeof parsed === "object" && "title" in parsed)
    assert.equal(typeof parsed.title, "string")
    return { name: download.suggestedFilename(), mimeType: "application/zip", buffer: bytes, title: parsed.title }
  } finally {
    await reader.close()
  }
}

test("제목 편집은 키보드로 열리고 빈 입력은 저장할 수 없다", async (t) => {
  const { context, page } = await openProject(t)
  try {
    const heading = page.getByRole("heading", { name: "제목 없는 프로젝트", exact: true })
    const initial = await heading.boundingBox()
    const titleSize = await heading.evaluate((node) => getComputedStyle(node).fontSize)
    const back = await page.getByRole("link", { name: "프로젝트 목록", exact: true }).boundingBox()
    const actions = await page.getByRole("group", { name: "파일 작업", exact: true }).boundingBox()
    assert.ok(initial && back && actions)
    assert.ok(initial.x >= back.x + back.width && initial.x + initial.width < actions.x)
    await heading.hover()
    const edit = page.getByRole("button", { name: "프로젝트 제목 수정", exact: true })
    await edit.waitFor({ state: "visible" })
    const hovered = await heading.boundingBox()
    assert.deepEqual(hovered, initial)
    await edit.focus()
    assert.equal(await edit.evaluate((node) => node === document.activeElement), true)
    await edit.press("Enter")

    const input = page.getByRole("textbox", { name: "프로젝트 제목", exact: true })
    const done = page.getByRole("button", { name: "제목 변경 완료", exact: true })
    await input.waitFor({ state: "visible" })
    assert.equal(await input.inputValue(), "제목 없는 프로젝트")
    assert.equal(await input.evaluate((node) => node.matches(":focus-visible")), true)
    const fieldStyle = await input.evaluate((node) => {
      const style = getComputedStyle(node)
      return { fontSize: style.fontSize, blockStart: style.borderBlockStartWidth, blockEnd: style.borderBlockEndWidth }
    })
    assert.equal(fieldStyle.fontSize, titleSize)
    assert.equal(fieldStyle.blockStart, "0px")
    assert.ok(Number.parseFloat(fieldStyle.blockEnd) > 0)
    assert.equal(await page.getByRole("button", { name: /취소/ }).count(), 0)
    await input.fill("")
    assert.equal(await done.isDisabled(), true)
    await input.fill(" \t ")
    assert.equal(await done.isDisabled(), true)
    await input.fill("새 캔버스")
    assert.equal(await done.isEnabled(), true)
    await done.click()
    await page.getByRole("heading", { name: "새 캔버스", exact: true }).waitFor()
  } finally {
    await context.close()
  }
})

test("모바일에서 현재 위치의 제목을 탭으로 편집하고 저장한 제목을 목록에서 다시 연다", async (t) => {
  const { context, page, projectUrl } = await openProject(t, true)
  try {
    const initialTitle = "제목 없는 프로젝트"
    const title = "모바일에서 저장한 제목"
    const heading = page.getByRole("heading", { name: initialTitle, exact: true })
    const edit = page.getByRole("button", { name: "프로젝트 제목 수정", exact: true })
    const back = page.getByRole("link", { name: "프로젝트 목록", exact: true })
    const files = page.getByRole("group", { name: "파일 작업", exact: true })
    const [titleBefore, backBefore, filesBefore] = await Promise.all([
      heading.boundingBox(), back.boundingBox(), files.boundingBox(),
    ])
    assert.ok(titleBefore && backBefore && filesBefore)
    await edit.tap()

    const input = page.getByRole("textbox", { name: "프로젝트 제목", exact: true })
    await input.and(page.locator(":focus")).waitFor()
    const selected = await input.evaluate((element: HTMLInputElement) =>
      element.value.slice(element.selectionStart ?? 0, element.selectionEnd ?? 0),
    )
    assert.equal(selected, initialTitle)
    const inputBox = await input.boundingBox()
    assert.ok(inputBox && inputBox.x >= backBefore.x + backBefore.width)
    assert.ok(inputBox.x < titleBefore.x + titleBefore.width)
    assert.deepEqual(await files.boundingBox(), filesBefore)

    const done = page.getByRole("button", { name: "제목 변경 완료", exact: true })
    await input.fill("")
    assert.equal(await done.isDisabled(), true)
    await input.fill("   ")
    assert.equal(await done.isDisabled(), true)
    await input.fill(title)
    await done.tap()
    await page.getByRole("heading", { name: title, exact: true }).waitFor()
    await edit.and(page.locator(":focus")).waitFor()

    await back.tap()
    await page.waitForURL(origin + "/")
    await page.getByRole("link", { name: title, exact: true }).tap()
    await page.waitForURL(projectUrl)
    await page.getByRole("heading", { name: title, exact: true }).waitFor()
  } finally {
    await context.close()
  }
})

test("저장한 제목은 다른 탭과 목록, 새로고침 및 편집용 ZIP 복원에 남는다", async (t) => {
  const { context, page, projectUrl, projectId } = await openProject(t)
  try {
    const title = "참고 이미지 캔버스"
    const other = await context.newPage()
    other.setDefaultTimeout(5000)
    await other.goto(projectUrl)
    await other.getByRole("heading", { name: "제목 없는 프로젝트", exact: true }).waitFor()
    await editTitle(page, title)
    await waitForSavedTitle(page, projectId, title)
    await other.getByRole("heading", { name: title, exact: true }).waitFor()
    const archive = await downloadArchive(page)
    assert.equal(archive.name, `${title}.nwlee.zip`)
    assert.equal(archive.title, title)

    await page.reload()
    await page.getByRole("heading", { name: title, exact: true }).waitFor()
    await page.getByRole("link", { name: "프로젝트 목록", exact: true }).click()
    await page.waitForURL(origin + "/")
    await page.getByRole("link", { name: new RegExp(title) }).waitFor()

    const chooser = page.waitForEvent("filechooser")
    await page.getByRole("button", { name: "ZIP 불러오기", exact: true }).click()
    await (await chooser).setFiles(archive)
    const dialog = page.getByRole("dialog", { name: "프로젝트 불러오기" })
    await dialog.getByText(archive.name, { exact: true }).waitFor()
    await dialog.getByRole("button", { name: "불러오기", exact: true }).click()
    await page.waitForURL("**/projects/*")
    assert.notEqual(page.url(), projectUrl)
    await page.getByRole("heading", { name: title, exact: true }).waitFor()
    await page.reload()
    await page.getByRole("heading", { name: title, exact: true }).waitFor()
  } finally {
    await context.close()
  }
})

test("키보드로 제목 저장에 실패하면 이전 제목과 현재 입력값 및 초점을 유지한다", async (t) => {
  const { context, page, projectId } = await openProject(t)
  try {
    const previous = "저장된 제목"
    const next = "다시 저장할 제목"
    await editTitle(page, previous)
    await waitForSavedTitle(page, projectId, previous)

    const interrupted = await page.evaluateHandle((title) => {
      const state = { interrupted: false }
      const original = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
        const request = original.call(this, value, key)
        if (!state.interrupted && this.name === "projects" && value && typeof value === "object" &&
          "title" in value && value.title === title) {
          state.interrupted = true
          IDBObjectStore.prototype.put = original
          request.addEventListener("success", () => this.transaction.abort(), { once: true })
        }
        return request
      }
      return state
    }, next)

    await page.getByRole("heading", { name: previous, exact: true }).hover()
    await page.getByRole("button", { name: "프로젝트 제목 수정", exact: true }).click()
    const input = page.getByRole("textbox", { name: "프로젝트 제목", exact: true })
    await input.fill(next)
    const done = page.getByRole("button", { name: "제목 변경 완료", exact: true })
    await input.press("Enter")
    await page.getByRole("alert").filter({ hasText: /제목.*저장|저장.*실패/ }).waitFor()
    assert.equal((await interrupted.jsonValue()).interrupted, true)
    assert.equal(await readSavedTitle(page, projectId), previous)
    assert.equal(await input.inputValue(), next)
    assert.equal(await input.evaluate((node) => node === document.activeElement), true)
    assert.equal(await done.isEnabled(), true)

    await input.press("Enter")
    await page.getByRole("heading", { name: next, exact: true }).waitFor()
    await waitForSavedTitle(page, projectId, next)
  } finally {
    await context.close()
  }
})
