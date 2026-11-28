import assert from "node:assert/strict"
import { test } from "node:test"

import { resizePanelWidth } from "../src/features/export-image/model/panel-width.ts"

test("왼쪽으로 끌면 패널이 넓어지고 오른쪽으로 끌면 좁아진다", () => {
  assert.equal(resizePanelWidth(400, -80, 320, 700), 480)
  assert.equal(resizePanelWidth(400, 50, 320, 700), 350)
})

test("패널 너비는 최솟값과 현재 화면의 가용 너비를 넘지 않는다", () => {
  assert.equal(resizePanelWidth(400, 200, 320, 700), 320)
  assert.equal(resizePanelWidth(400, -400, 320, 700), 700)
})

test("화면이 최소 패널 너비보다 좁거나 열린 뒤 줄어들면 화면 너비를 우선한다", () => {
  assert.equal(resizePanelWidth(400, 0, 320, 280), 280)
  assert.equal(resizePanelWidth(400, 0, 320, 360), 360)
})
