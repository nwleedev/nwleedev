import assert from "node:assert/strict"
import { test } from "vitest"

import {
  borderOuterBounds,
  createDetachedMemo,
  createMemoText,
  groupContentBounds,
  groupOuterBadgeRect,
  outsideBadgeRect,
  type ImageGroup,
  type Placement,
  type ProjectDocument,
} from "@/entities/project"
import {
  exportContentKey,
  exportGroups,
  exportImages,
  exportRequestFormat,
  exportStandaloneMemos,
  requestBounds,
  thumbnailRequest,
  type Region,
} from "@/features/export-image"
import { exportBounds, overlapsOutput } from "@/shared/export"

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

test("exportRequestFormat은 PNG와 SVG에 항상 quality 1을 반환하고 JPG에만 정규화된 품질을 적용한다", () => {
  assert.deepEqual(exportRequestFormat("png", 40), { format: "png", quality: 1 })
  assert.deepEqual(exportRequestFormat("svg", 25), { format: "svg", quality: 1 })
  assert.deepEqual(exportRequestFormat("jpg", 72), { format: "jpg", quality: 0.72 })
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
  const expectedGroupBadge = groupOuterBadgeRect(contentBounds, group.border, "캐릭터 시트")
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

test("exportGroups는 매칭 배치가 없거나 자산이 누락된 빈 그룹을 제외한다", () => {
  const validPlacement: Placement = {
    id: "p-valid",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 1,
    groupId: "g-valid",
    x: 10,
    y: 20,
    width: 100,
    height: 80,
    zIndex: 0,
    quality: 100,
  }
  const missingAssetPlacement: Placement = {
    id: "p-missing",
    projectId: project.id,
    assetId: "missing-asset",
    registrationOrder: 2,
    groupId: "g-missing-asset",
    x: 200,
    y: 20,
    width: 100,
    height: 80,
    zIndex: 1,
    quality: 100,
  }
  const groups: ImageGroup[] = [
    { id: "g-empty", projectId: project.id, order: 1, zIndex: 0 },
    { id: "g-missing-asset", projectId: project.id, order: 2, zIndex: 1 },
    { id: "g-valid", projectId: project.id, order: 3, zIndex: 2 },
  ]
  const document: ProjectDocument = {
    project,
    assets: [asset],
    placements: [validPlacement, missingAssetPlacement],
    groups,
    memos: [],
    memoUpdates: [],
  }

  assert.deepEqual(exportImages(document).map((image) => image.id), ["p-valid"])
  assert.deepEqual(exportGroups(document).map((group) => group.id), ["g-valid"])
})

test("단독으로 남은 order 2 그룹은 exportGroups와 exportContentKey 모두 group.order 기준으로 처리한다", () => {
  const member: Placement = {
    id: "p-remaining",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 1,
    groupId: "g-second",
    x: 40,
    y: 60,
    width: 120,
    height: 90,
    zIndex: 0,
    quality: 100,
  }
  const secondGroup: ImageGroup = {
    id: "g-second",
    projectId: project.id,
    order: 2,
    border: { enabled: true, width: 4, color: "#112233" },
    zIndex: 0,
  }
  const firstOrderGroup: ImageGroup = {
    ...secondGroup,
    order: 1,
  }
  const documentWithOrderTwo: ProjectDocument = {
    project,
    assets: [asset],
    placements: [member],
    groups: [secondGroup],
    memos: [],
    memoUpdates: [],
  }
  const documentWithOrderOne: ProjectDocument = {
    ...documentWithOrderTwo,
    groups: [firstOrderGroup],
  }

  const exported = exportGroups(documentWithOrderTwo)
  assert.equal(exported.length, 1)
  assert.equal(exported[0].badge.label, "그룹 2")

  const contentBounds = groupContentBounds([member])
  assert.ok(contentBounds)
  assert.deepEqual(
    exported[0].badge.rect,
    groupOuterBadgeRect(contentBounds, secondGroup.border, "그룹 2"),
  )

  const keyForOrderTwo = exportContentKey(documentWithOrderTwo)
  const keyForOrderTwoRepeat = exportContentKey({
    ...documentWithOrderTwo,
    groups: [{ ...secondGroup }],
  })
  const keyForOrderOne = exportContentKey(documentWithOrderOne)

  assert.equal(keyForOrderTwo, keyForOrderTwoRepeat)
  assert.notEqual(keyForOrderTwo, keyForOrderOne)
})

test("thumbnailRequest는 숨겨진 독립 메모를 제외하고 보이는 독립 메모를 0px 여백으로 포함한다", () => {
  const visibleMemo = createDetachedMemo("memo-visible", project.id, { x: 320, y: 180 }, 3)
  const hiddenMemo = {
    ...createDetachedMemo("memo-hidden", project.id, { x: 900, y: 700 }, 4),
    hidden: true,
  }
  const placement: Placement = {
    id: "p-mixed",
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
  const mixedDocument: ProjectDocument = {
    project,
    assets: [asset],
    placements: [placement],
    groups: [],
    memos: [hiddenMemo, visibleMemo],
    memoUpdates: [
      { memoId: visibleMemo.id, updateId: "u-visible", payload: memoPayload("보이는 메모") },
      { memoId: hiddenMemo.id, updateId: "u-hidden", payload: memoPayload("숨긴 메모") },
    ],
  }

  const standaloneMemos = exportStandaloneMemos(mixedDocument)
  assert.deepEqual(standaloneMemos.map((memo) => memo.id), ["memo-visible"])

  const images = exportImages(mixedDocument)
  const thumbnail = thumbnailRequest(mixedDocument, style)
  assert.ok(thumbnail)
  assert.deepEqual(thumbnail.request.bounds, exportBounds([
    images[0].rect,
    images[0].badge.rect,
    { x: 320, y: 180, width: visibleMemo.width, height: visibleMemo.height },
  ], 0))

  const hiddenOnlyDocument: ProjectDocument = {
    project,
    assets: [],
    placements: [],
    groups: [],
    memos: [hiddenMemo],
    memoUpdates: [{ memoId: hiddenMemo.id, updateId: "u-hidden-only", payload: memoPayload("숨긴 메모") }],
  }
  assert.equal(thumbnailRequest(hiddenOnlyDocument, style), undefined)
})

test("사용자 지정 region 경계 밖의 배치는 overlapsOutput 판정에서 제외된다", () => {
  const insidePlacement: Placement = {
    id: "p-inside",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 1,
    x: 50,
    y: 60,
    width: 80,
    height: 60,
    zIndex: 0,
    quality: 100,
  }
  const edgeTouchingPlacement: Placement = {
    id: "p-edge",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 2,
    x: 200,
    y: 60,
    width: 80,
    height: 60,
    zIndex: 1,
    quality: 100,
  }
  const outsidePlacement: Placement = {
    id: "p-outside",
    projectId: project.id,
    assetId: asset.id,
    registrationOrder: 3,
    x: 400,
    y: 350,
    width: 100,
    height: 80,
    zIndex: 2,
    quality: 100,
  }
  const document: ProjectDocument = {
    project,
    assets: [asset],
    placements: [insidePlacement, edgeTouchingPlacement, outsidePlacement],
    groups: [],
    memos: [],
    memoUpdates: [],
  }
  const region: Region = {
    kind: "rectangle",
    points: [
      { x: 20, y: 30 },
      { x: 200, y: 180 },
    ],
  }

  const images = exportImages(document)
  const regionBounds = requestBounds(images, 32, region)
  assert.ok(regionBounds)
  assert.deepEqual(regionBounds, { x: 20, y: 30, width: 180, height: 150 })

  const visibleIds = images
    .filter((image) => overlapsOutput(regionBounds, image.rect))
    .map((image) => image.id)
  assert.deepEqual(visibleIds, ["p-inside"])

  const degenerateRegions: readonly Region[] = [
    { kind: "rectangle", points: [] },
    { kind: "rectangle", points: [{ x: 10, y: 10 }, { x: 10, y: 80 }] },
    { kind: "rectangle", points: [{ x: 10, y: 10 }, { x: 90, y: 10 }] },
  ]
  for (const degenerate of degenerateRegions) {
    assert.equal(requestBounds(images, 32, degenerate), undefined)
  }
})
