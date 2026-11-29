import assert from "node:assert/strict"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

import { resizeSelection, selectionInBounds } from "../src/features/export-image/model/resize-selection.ts"
import type { ProjectDocument } from "../src/entities/project/index.ts"
import { exportBounds, fitsOutput } from "../src/shared/export/index.ts"

const root = fileURLToPath(new URL("../", import.meta.url))
const server = await createServer({ root, server: { middlewareMode: true, ws: false } })
after(() => server.close())
const { exportContentKey, selectionForContent, updateExportSelection } = await server.ssrLoadModule(
  "/src/features/export-image/model/export-selection-state.ts",
) as typeof import("../src/features/export-image/model/export-selection-state.ts")

test("the initial export includes 32 pixels around the content", () => {
  const source = exportBounds([{ x: 40, y: 60, width: 200, height: 100 }], 32)
  assert.ok(source)

  assert.deepEqual(selectionInBounds(undefined, source), {
    x: 8,
    y: 28,
    width: 264,
    height: 164,
  })
})

test("edge and corner handles change the exported rectangle", () => {
  const source = exportBounds([{ x: 40, y: 60, width: 200, height: 100 }], 32)
  assert.ok(source)

  const leftEdge = resizeSelection(selectionInBounds(undefined, source), source, [-1, 0], 20, 0)
  assert.deepEqual(leftEdge, { x: 28, y: 28, width: 244, height: 164 })

  const bottomRightCorner = resizeSelection(leftEdge, source, [1, 1], -12, -24)
  assert.deepEqual(bottomRightCorner, { x: 28, y: 28, width: 232, height: 140 })

  assert.deepEqual(selectionInBounds(undefined, source), source)
})

test("resizing an oversized export allows output until the range is reset", () => {
  const source = exportBounds([{ x: 0, y: 0, width: 12_250, height: 1_000 }], 32)
  assert.ok(source)

  const initial = selectionInBounds(undefined, source)
  assert.equal(fitsOutput(initial), false)

  const resized = resizeSelection(initial, source, [1, 0], -100, 0)
  assert.equal(fitsOutput(resized), true)
  assert.deepEqual(resized, { x: -32, y: -32, width: 12_214, height: 1_064 })

  const reset = selectionInBounds(undefined, source)
  assert.deepEqual(reset, initial)
  assert.equal(fitsOutput(reset), false)
})

const project = { id: "project", title: "참고 이미지", updatedAt: 0, revision: 1 }
const asset = { id: "asset", projectId: project.id, mimeType: "image/png", originalWidth: 100, originalHeight: 80, original: new Blob([new Uint8Array([1])]) }
const placement = { id: "placement", projectId: project.id, assetId: asset.id, x: 40, y: 60, width: 100, height: 80, zIndex: 0, quality: 100 }
const memo = { id: "memo", placementId: placement.id, side: "bottom" as const, width: 100, height: 40 }
const document: ProjectDocument = { project, assets: [asset], placements: [placement], memos: [memo], memoUpdates: [] }
const defaultBounds = { x: 8, y: 28, width: 164, height: 184 }
const chosenBounds = { x: 28, y: 48, width: 120, height: 120 }

test("제목과 저장 리비전만 바뀌면 내보내기 범위를 유지한다", () => {
  const bodies = new Map([[memo.id, "붉은 암벽"]])
  const key = exportContentKey(document, bodies)
  const renamed = { ...document, project: { ...project, title: "새 제목", revision: 2, updatedAt: 10 } }
  const state = { contentKey: key, applied: chosenBounds }

  assert.equal(exportContentKey(renamed, bodies), key)
  assert.deepEqual(selectionForContent(state, exportContentKey(renamed, bodies)), state)
})

test("이미지 배치나 메모 본문이 바뀌면 이전 내보내기 범위를 버린다", () => {
  const bodies = new Map([[memo.id, "붉은 암벽"]])
  const key = exportContentKey(document, bodies)
  const state = { contentKey: key, applied: chosenBounds, draft: chosenBounds }
  const moved = { ...document, placements: [{ ...placement, x: placement.x + 20 }] }
  const changedBody = new Map([[memo.id, "푸른 그림자"]])

  for (const changedKey of [exportContentKey(moved, bodies), exportContentKey(document, changedBody)]) {
    assert.notEqual(changedKey, key)
    assert.deepEqual(selectionForContent(state, changedKey), { contentKey: changedKey })
  }
})

test("이미지 불투명도를 바꾸면 이전 내보내기 범위를 버린다", () => {
  const bodies = new Map([[memo.id, "붉은 암벽"]])
  const state = { contentKey: exportContentKey(document, bodies), applied: chosenBounds }
  const edited = { ...document, placements: [{ ...placement, opacity: 40 }] }
  const editedKey = exportContentKey(edited, bodies)

  assert.deepEqual(selectionForContent(state, editedKey), { contentKey: editedKey })
})

test("메모 배경색을 바꾸면 이전 범위를 버리고 같은 색상의 대소문자 표기는 유지한다", () => {
  const bodies = new Map([[memo.id, "붉은 암벽"]])
  const before = { ...document, memos: [{ ...memo, backgroundColor: "#225588" }] }
  const state = { contentKey: exportContentKey(before, bodies), applied: chosenBounds }
  const edited = { ...document, memos: [{ ...memo, backgroundColor: "#2A6BCD" }] }
  const editedKey = exportContentKey(edited, bodies)

  assert.deepEqual(selectionForContent(state, editedKey), { contentKey: editedKey })
  const saved = { contentKey: editedKey, applied: chosenBounds }
  const sameColor = { ...document, memos: [{ ...memo, backgroundColor: "#2a6bcd" }] }
  assert.deepEqual(selectionForContent(saved, exportContentKey(sameColor, bodies)), saved)
})

test("전체 화면에서 초안을 바꿔도 적용한 사각형은 유지된다", () => {
  const key = "content"
  const applied = { contentKey: key, applied: chosenBounds }
  const opened = updateExportSelection(applied, key, { type: "open" })
  const changed = updateExportSelection(opened, key, { type: "change", region: defaultBounds })

  assert.deepEqual(opened, { contentKey: key, applied: chosenBounds, draft: chosenBounds })
  assert.deepEqual(changed, { contentKey: key, applied: chosenBounds, draft: defaultBounds })
  assert.deepEqual(updateExportSelection(changed, key, { type: "cancel" }), applied)
})

test("초안을 적용하고 기본 사각형으로 되돌리면 사용자 지정값을 제거한다", () => {
  const key = "content"
  const opened = updateExportSelection({ contentKey: key }, key, { type: "open" })
  const changed = updateExportSelection(opened, key, { type: "change", region: chosenBounds })
  const applied = updateExportSelection(changed, key, { type: "apply", bounds: defaultBounds })

  assert.deepEqual(applied, { contentKey: key, applied: chosenBounds })
  const reopened = updateExportSelection(applied, key, { type: "open" })
  assert.deepEqual(updateExportSelection(reopened, key, { type: "cancel" }), applied)
  const defaultSelection = updateExportSelection(
    updateExportSelection(reopened, key, { type: "change", region: defaultBounds }),
    key,
    { type: "apply", bounds: defaultBounds },
  )
  assert.deepEqual(defaultSelection, { contentKey: key })
})

test("범위 초기화는 적용값과 초안을 모두 지운다", () => {
  const state = { contentKey: "content", applied: chosenBounds, draft: defaultBounds }
  assert.deepEqual(updateExportSelection(state, "content", { type: "reset" }), { contentKey: "content" })
})
