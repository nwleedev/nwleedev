import assert from "node:assert/strict"
import { test } from "vitest"

import { createDetachedMemo, createMemoText, type ImageGroup, type ProjectDocument } from "@/entities/project/index"
import { resizeSelection, selectionInBounds } from "@/features/export-image/model/resize-selection"
import { exportBounds, fitsOutput } from "@/shared/export/index"

import { exportContentKey, selectionForContent, updateExportSelection } from "@/features/export-image/model/export-selection-state"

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
const placement = {
  id: "placement",
  projectId: project.id,
  assetId: asset.id,
  registrationOrder: 1,
  x: 40,
  y: 60,
  width: 100,
  height: 80,
  zIndex: 0,
  quality: 100,
  border: { enabled: true, width: 1, color: "#000000" },
}
const group: ImageGroup = {
  id: "group-1",
  projectId: project.id,
  order: 1,
  zIndex: 1,
  border: { enabled: true, width: 1, color: "#000000" },
}
const document: ProjectDocument = {
  project,
  assets: [asset],
  placements: [placement],
  groups: [],
  memos: [],
  memoUpdates: [],
}
const defaultBounds = { x: 8, y: 28, width: 164, height: 184 }
const chosenBounds = { x: 28, y: 48, width: 120, height: 120 }

test("제목과 저장 리비전만 바뀌면 내보내기 범위를 유지한다", () => {
  const key = exportContentKey(document)
  const renamed = { ...document, project: { ...project, title: "새 제목", revision: 2, updatedAt: 10 } }
  const state = { contentKey: key, applied: chosenBounds }

  assert.equal(exportContentKey(renamed), key)
  assert.deepEqual(selectionForContent(state, exportContentKey(renamed)), state)
})

function memoPayload(body: string): Uint8Array {
  const text = createMemoText()
  try {
    text.replace(0, 0, body)
    return text.takeUpdate() ?? new Uint8Array()
  } finally {
    text.destroy()
  }
}

test("독립 메모를 생성, 편집, 이동, 배경색 변경해도 내보내기 범위를 유지한다", () => {
  const baseKey = exportContentKey(document)
  const state = { contentKey: baseKey, applied: chosenBounds }
  const memo = createDetachedMemo("memo-1", project.id, { x: 200, y: 120 }, 1)
  const created: ProjectDocument = {
    ...document,
    memos: [memo],
    memoUpdates: [{ memoId: memo.id, updateId: "u1", payload: memoPayload("붉은 암벽") }],
  }
  const editedBody: ProjectDocument = {
    ...created,
    memoUpdates: [{ memoId: memo.id, updateId: "u2", payload: memoPayload("푸른 그림자") }],
  }
  const movedMemo: ProjectDocument = {
    ...editedBody,
    memos: [{ ...memo, x: 360, y: 240, width: 280, height: 190 }],
  }
  const recoloredMemo: ProjectDocument = {
    ...movedMemo,
    memos: [{ ...movedMemo.memos[0], backgroundColor: "#2A6BCD" }],
  }

  for (const variant of [created, editedBody, movedMemo, recoloredMemo]) {
    const nextKey = exportContentKey(variant)
    assert.equal(nextKey, baseKey)
    assert.deepEqual(selectionForContent(state, nextKey), state)
  }
})

test("이미지 배치나 불투명도가 바뀌면 이전 내보내기 범위를 버린다", () => {
  const key = exportContentKey(document)
  const state = { contentKey: key, applied: chosenBounds, draft: chosenBounds }
  const moved = { ...document, placements: [{ ...placement, x: placement.x + 20 }] }
  const dimmed = { ...document, placements: [{ ...placement, opacity: 40 }] }

  for (const changedKey of [exportContentKey(moved), exportContentKey(dimmed)]) {
    assert.notEqual(changedKey, key)
    assert.deepEqual(selectionForContent(state, changedKey), { contentKey: changedKey })
  }
})

test("이미지 배지 라벨이나 테두리가 바뀌면 이전 내보내기 범위를 버린다", () => {
  const key = exportContentKey(document)
  const state = { contentKey: key, applied: chosenBounds }
  const relabeled = { ...document, placements: [{ ...placement, label: "메인 컷" }] }
  const reordered = { ...document, placements: [{ ...placement, registrationOrder: 2 }] }
  const disabledBorder = {
    ...document,
    placements: [{ ...placement, border: { enabled: false, width: 1, color: "#000000" } }],
  }
  const thickerBorder = {
    ...document,
    placements: [{ ...placement, border: { enabled: true, width: 4, color: "#000000" } }],
  }
  const recoloredBorder = {
    ...document,
    placements: [{ ...placement, border: { enabled: true, width: 1, color: "#FF3366" } }],
  }

  for (const candidate of [relabeled, reordered, disabledBorder, thickerBorder, recoloredBorder]) {
    const nextKey = exportContentKey(candidate)
    assert.notEqual(nextKey, key)
    assert.deepEqual(selectionForContent(state, nextKey), { contentKey: nextKey })
  }
})

test("그룹 테두리나 라벨이 바뀌면 이전 내보내기 범위를 버린다", () => {
  const grouped: ProjectDocument = {
    ...document,
    placements: [{ ...placement, groupId: group.id }],
    groups: [group],
  }
  const key = exportContentKey(grouped)
  const state = { contentKey: key, applied: chosenBounds }
  const relabeledGroup: ProjectDocument = {
    ...grouped,
    groups: [{ ...group, label: "배경 세트" }],
  }
  const borderWidthChanged: ProjectDocument = {
    ...grouped,
    groups: [{ ...group, border: { enabled: true, width: 5, color: "#000000" } }],
  }
  const borderColorChanged: ProjectDocument = {
    ...grouped,
    groups: [{ ...group, border: { enabled: true, width: 1, color: "#22AA66" } }],
  }
  const borderDisabled: ProjectDocument = {
    ...grouped,
    groups: [{ ...group, border: { enabled: false, width: 1, color: "#000000" } }],
  }

  for (const candidate of [relabeledGroup, borderWidthChanged, borderColorChanged, borderDisabled]) {
    const nextKey = exportContentKey(candidate)
    assert.notEqual(nextKey, key)
    assert.deepEqual(selectionForContent(state, nextKey), { contentKey: nextKey })
  }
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
