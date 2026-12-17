import type { Locator, Page } from "@playwright/test"

export type Box = {
  x: number
  y: number
  width: number
  height: number
}

export async function paintedFrame(page: Page, frames = 2): Promise<void> {
  await page.evaluate((count) => new Promise<void>((resolve) => {
    let remaining = Math.max(0, count)
    function step() {
      if (remaining <= 0) {
        resolve()
        return
      }
      remaining -= 1
      requestAnimationFrame(step)
    }
    step()
  }), frames)
}

export async function waitForStableBox(locator: Locator): Promise<Box> {
  await locator.waitFor({ state: "visible" })
  const handle = await locator.elementHandle()
  if (!handle) {
    throw new Error("Element handle is unavailable")
  }
  try {
    await handle.waitForElementState("stable")
  } finally {
    await handle.dispose()
  }
  const box = await locator.boundingBox()
  if (!box) {
    throw new Error("Element bounding box is unavailable")
  }
  return box
}
