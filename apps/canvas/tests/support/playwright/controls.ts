import {
  expect,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from "@playwright/test"

export type OpenContextFn = (
  options?: BrowserContextOptions,
) => Promise<BrowserContext>

export type OpenEditorOptions = {
  viewport?: { width: number; height: number }
  mobile?: boolean
  deviceScaleFactor?: number
  acceptDownloads?: boolean
  reducedMotion?: "reduce" | "no-preference"
}

const desktopViewport = { width: 1440, height: 900 }
const mobileViewport = { width: 390, height: 844 }

export async function openNewEditor(
  openContext: OpenContextFn,
  options?: OpenEditorOptions,
): Promise<{ context: BrowserContext; page: Page }> {
  const mobile = Boolean(options?.mobile)
  const defaultViewport = mobile ? mobileViewport : desktopViewport
  const contextOptions: BrowserContextOptions = {
    viewport: options?.viewport ?? defaultViewport,
    hasTouch: mobile,
    deviceScaleFactor: options?.deviceScaleFactor ?? 1,
    acceptDownloads: options?.acceptDownloads ?? true,
  }
  if (options?.reducedMotion !== undefined) {
    contextOptions.reducedMotion = options.reducedMotion
  }

  const context = await openContext(contextOptions)
  const page = await context.newPage()
  await page.goto("/")

  const createProjectButton = page.getByRole("button", {
    name: "새 프로젝트",
    exact: true,
  })
  if (mobile) {
    await createProjectButton.tap()
  } else {
    await createProjectButton.click()
  }

  await page.waitForURL("**/projects/*")
  await page
    .getByRole("button", { name: "이미지 추가", exact: true })
    .waitFor({ state: "visible" })

  return { context, page }
}

export async function fillHexColor(input: Locator, hex: string): Promise<void> {
  await input.fill(hex)
  await input.press("Enter")
}

export async function waitForInputValue(
  input: Locator,
  expected: string,
  timeout = 5000,
): Promise<void> {
  await expect(input).toHaveValue(expected, { timeout })
}

export async function expectInViewport(locator: Locator): Promise<void> {
  await expect(locator).toBeVisible()
  const viewport =
    locator.page().viewportSize() ??
    (await locator.evaluate((element) => {
      const view = element.ownerDocument.defaultView
      const visual = view?.visualViewport
      const width = visual ? visual.width : (view?.innerWidth ?? 0)
      const height = visual ? visual.height : (view?.innerHeight ?? 0)
      return { width, height }
    }))

  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  const right = box.x + box.width
  const bottom = box.y + box.height
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(right).toBeLessThanOrEqual(viewport.width)
  expect(bottom).toBeLessThanOrEqual(viewport.height)
}

export async function fitCanvasView(
  page: Page,
  touch = false,
): Promise<void> {
  const fitButton = page.getByRole("button", {
    name: "전체 보기",
    exact: true,
  })
  if (touch) {
    await fitButton.tap()
    return
  }
  await fitButton.click()
}
