import assert from "node:assert/strict"
import { test } from "vitest"

import {
  borderOuterBounds,
  createDetachedMemo,
  createMemoText,
  groupContentBounds,
  outsideBadgeRect,
  type ImageGroup,
  type Placement,
  type ProjectDocument,
} from "@/entities/project/index"
import { exportRequestFormat } from "@/features/export-image/model/export-quality"
import {
  exportGroups,
  exportImages,
  exportStandaloneMemos,
  requestBounds,
} from "@/features/export-image/model/request"
import { thumbnailRequest } from "@/features/export-image/model/thumbnail-request"
import { exportBounds } from "@/shared/export/index"

const project = { id: "project", title: "합성 내보내기", updatedAt: 0, revision: 1 }
const asset = {
  id: "asset-1",
  projectId: project.id,
  mimeType: "image/png",
  originalWidth: 160,
  originalHeight: 120,
  original: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
}
const style = {
  ink: "#222222",
  memoTypography: { fontFamily: "system-ui, sans-serif", lineHeightRatio: 1.4 },
}

function memoPayload(body: string): Uint8Array {
  const text = createMemoText()
  try {
    text.replace(0, 0, body)
    return text.takeUpdate() ?? new Uint8Array()
  } finally {
    text.destroy()
  }
}

test("JPG 품질 0과 100을 인코더 범위의 양 끝으로 변환한다", () => {
  assert.deepEqual(exportRequestFormat("jpg", 0), { format: "jpg", quality: 0 })
  assert.deepEqual(exportRequestFormat("jpg", 100), { format: "jpg", quality: 1 })
})

test("PNG와 SVG 요청은 이전 JPG 품질과 관계없이 기본 품질을 사용한다", () => {
  for (const format of ["png", "svg"] as const) {
    assert.deepEqual(exportRequestFormat(format, 37), { format, quality: 1 })
  }
})

test("exportImages는 메모를 제외하고 테두리와 바깥쪽 배지를 채운다", () => {
  const placement: Placement = {
    id: "placement-1",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 1,
    label: "컷 A",
    border: { enabled: true, width: 3, color: "#112233" },
    x: 50,
    y: 80,
    width: 160,
    height: 120,
    zIndex: 2,
    quality: 85,
    opacity: 75,
  }
  const memo = createDetachedMemo("memo-1", project.id, { x: 400, y: 300 }, 5)
  const document: ProjectDocument = {
    project,
    assets: [asset],
    placements: [placement],
    groups: [],
    memos: [memo],
    memoUpdates: [{ memoId: memo.id, updateId: "u1", payload: memoPayload("메모 본문") }],
  }

  const images = exportImages(document)
  assert.equal(images.length, 1)
  const [image] = images
  assert.equal("memo" in image, false)
  assert.equal(image.zIndex, 2)
  assert.equal(image.opacity, 0.75)
  assert.deepEqual(image.border, { enabled: true, width: 3, color: "#112233" })
  assert.deepEqual(image.badge, {
    rect: outsideBadgeRect({ x: 50, y: 80, width: 160, height: 120 }, "컷 A"),
    label: "컷 A",
    kind: "image",
  })
})

test("requestBounds는 이미지 배지, 그룹 바깥쪽 테두리, 그룹 배지와 32px 여백을 포함한다", () => {
  const first: Placement = {
    id: "p1",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 1,
    groupId: "g1",
    x: 100,
    y: 120,
    width: 100,
    height: 80,
    zIndex: 0,
    quality: 100,
  }
  const second: Placement = {
    id: "p2",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 2,
    groupId: "g1",
    x: 240,
    y: 120,
    width: 100,
    height: 80,
    zIndex: 1,
    quality: 100,
  }
  const group: ImageGroup = {
    id: "g1",
    projectId: project.id,
    order: 1,
    label: "캐릭터 시트",
    border: { enabled: true, width: 6, color: "#445566" },
    zIndex: 0,
  }
  const emptyGroup: ImageGroup = {
    id: "g-empty",
    projectId: project.id,
    order: 2,
    zIndex: 3,
  }
  const document: ProjectDocument = {
    project,
    assets: [asset],
    placements: [first, second],
    groups: [group, emptyGroup],
    memos: [],
    memoUpdates: [],
  }

  const images = exportImages(document)
  const groups = exportGroups(document)
  assert.equal(groups.length, 1)

  const contentBounds = groupContentBounds([first, second])
  assert.ok(contentBounds)
  const expectedGroupBadge = outsideBadgeRect(contentBounds, "캐릭터 시트")
  assert.deepEqual(groups[0].badge, {
    rect: expectedGroupBadge,
    label: "캐릭터 시트",
    kind: "group",
  })

  const expected = exportBounds([
    images[0].rect,
    images[0].badge.rect,
    images[1].rect,
    images[1].badge.rect,
    borderOuterBounds(contentBounds, 6),
    expectedGroupBadge,
  ], 32)
  assert.deepEqual(requestBounds(images, 32, undefined, groups), expected)
})

test("thumbnailRequest는 독립 메모를 포함하고 합성 내보내기는 메모를 제외한다", () => {
  const placement: Placement = {
    id: "p1",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 1,
    x: 20,
    y: 40,
    width: 100,
    height: 80,
    zIndex: 0,
    quality: 100,
  }
  const memo = createDetachedMemo("memo-1", project.id, { x: 500, y: 400 }, 2)
  const document: ProjectDocument = {
    project,
    assets: [asset],
    placements: [placement],
    groups: [],
    memos: [memo],
    memoUpdates: [{ memoId: memo.id, updateId: "u1", payload: memoPayload("썸네일 메모") }],
  }

  const compositeImages = exportImages(document)
  const compositeGroups = exportGroups(document)
  const compositeBounds = requestBounds(compositeImages, 32, undefined, compositeGroups)
  assert.ok(compositeBounds)
  assert.equal(compositeBounds.x + compositeBounds.width < 500, true)

  const standaloneMemos = exportStandaloneMemos(document)
  assert.equal(standaloneMemos.length, 1)
  assert.equal(standaloneMemos[0].body, "썸네일 메모")

  const thumbnail = thumbnailRequest(document, style)
  assert.ok(thumbnail)
  assert.equal(thumbnail.request.memos?.length, 1)
  assert.equal(thumbnail.request.memos?.[0].body, "썸네일 메모")
  assert.equal(thumbnail.request.bounds.x + thumbnail.request.bounds.width >= 500 + memo.width, true)

  const memoOnlyDocument: ProjectDocument = {
    ...document,
    placements: [],
  }
  const memoOnlyThumbnail = thumbnailRequest(memoOnlyDocument, style)
  assert.ok(memoOnlyThumbnail)
  assert.equal(memoOnlyThumbnail.request.images.length, 0)
  assert.equal(memoOnlyThumbnail.request.memos?.length, 1)
  assert.deepEqual(memoOnlyThumbnail.request.bounds, {
    x: 500,
    y: 400,
    width: memo.width,
    height: memo.height,
  })
})
