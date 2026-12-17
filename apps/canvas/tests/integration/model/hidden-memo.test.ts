import assert from "node:assert/strict"
import { test } from "vitest"

import {
  attachedMemoRect,
  createDetachedMemo,
  createMemoText,
  defaultBorderStyle,
  readMemoBodies,
  type BorderStyle,
  type ImageGroup,
  type Memo,
  type Placement,
  type ProjectDocument,
} from "@/entities/project/index"
import { exportGroups, exportImages, requestBounds } from "@/features/export-image/model/request"
import { thumbnailRequest } from "@/features/export-image/model/thumbnail-request"
import { buildManifest, format, version } from "@/features/project-archive/model/manifest"
import { parseManifest, UnsupportedArchiveVersion } from "@/features/project-archive/model/parse-manifest"
import { restoreDocument } from "@/features/project-archive/model/restore-document"

const originalA = new Uint8Array([1, 2, 3])
const originalB = new Uint8Array([4, 5, 6])
const project = { id: "project", title: "참고 이미지", revision: 1, updatedAt: 0 }
const assetA = {
  id: "photo-a",
  projectId: project.id,
  mimeType: "image/png",
  originalWidth: 100,
  originalHeight: 80,
  original: new Blob([originalA], { type: "image/png" }),
}
const assetB = {
  id: "photo-b",
  projectId: project.id,
  mimeType: "image/png",
  originalWidth: 120,
  originalHeight: 90,
  original: new Blob([originalB], { type: "image/png" }),
}
const imageBorder: BorderStyle = { enabled: true, width: 2, color: "#1A2B3C" }
const groupBorder: BorderStyle = { enabled: true, width: 3, color: "#4D5E6F" }
const group: ImageGroup = {
  id: "group-1",
  projectId: project.id,
  order: 1,
  label: "시안 묶음",
  border: groupBorder,
  zIndex: 1,
}
const placementA: Placement = {
  id: "image-a",
  assetId: assetA.id,
  projectId: project.id,
  registrationOrder: 1,
  label: "대표 컷",
  border: imageBorder,
  groupId: group.id,
  x: 0,
  y: 0,
  width: 100,
  height: 80,
  quality: 100,
  zIndex: 1,
}
const placementB: Placement = {
  id: "image-b",
  assetId: assetB.id,
  projectId: project.id,
  registrationOrder: 2,
  border: { ...defaultBorderStyle },
  groupId: group.id,
  x: 120,
  y: 10,
  width: 120,
  height: 90,
  quality: 100,
  zIndex: 2,
}
const detachedMemo: Memo = {
  ...createDetachedMemo("memo-1", project.id, { x: 260, y: 30 }, 5),
  width: 180,
  height: 96,
  fontSize: 20,
  backgroundColor: "#2A6BCD",
}
const body = "붉은 암벽과 푸른 그림자"
const thumbnailStyle = { ink: "#161416", memoTypography: { fontFamily: "sans-serif", lineHeightRatio: 1.5 } }

function createUpdate(memoId: string, textBody: string) {
  const memoText = createMemoText()
  try {
    memoText.replace(0, 0, textBody)
    const payload = memoText.takeUpdate()
    assert.ok(payload)
    return { memoId, updateId: `update-${memoId}`, payload }
  } finally {
    memoText.destroy()
  }
}

const document: ProjectDocument = {
  project,
  assets: [assetA, assetB],
  groups: [group],
  placements: [placementA, placementB],
  memos: [detachedMemo],
  memoUpdates: [createUpdate(detachedMemo.id, body)],
}

test("zip v3 round-trip preserves groups, placement metadata, detached memos, and original bytes", async () => {
  const saved = buildManifest(document)
  assert.equal(saved.version, 3)
  assert.equal(saved.groups.length, 1)
  assert.deepEqual(saved.groups[0], {
    id: group.id,
    order: 1,
    zIndex: 1,
    label: "시안 묶음",
    border: groupBorder,
  })
  assert.equal(saved.placements[0].registrationOrder, 1)
  assert.equal(saved.placements[0].label, "대표 컷")
  assert.deepEqual(saved.placements[0].border, imageBorder)
  assert.equal(saved.placements[0].groupId, group.id)
  assert.deepEqual(saved.memos[0], {
    id: detachedMemo.id,
    x: 260,
    y: 30,
    zIndex: 5,
    width: 180,
    height: 96,
    fontSize: 20,
    backgroundColor: "#2A6BCD",
    body,
  })

  const parsed = parseManifest(JSON.parse(JSON.stringify(saved)), format, version)
  const originals = [assetA.original, assetB.original]
  const restored = await restoreDocument(parsed, async (index) => originals[index])

  assert.equal(restored.groups?.length, 1)
  const [restoredGroup] = restored.groups ?? []
  assert.notEqual(restoredGroup.id, group.id)
  assert.equal(restoredGroup.projectId, restored.project.id)
  assert.equal(restoredGroup.order, 1)
  assert.equal(restoredGroup.zIndex, 1)
  assert.equal(restoredGroup.label, "시안 묶음")
  assert.deepEqual(restoredGroup.border, groupBorder)

  assert.equal(restored.placements[0].registrationOrder, 1)
  assert.equal(restored.placements[0].label, "대표 컷")
  assert.deepEqual(restored.placements[0].border, imageBorder)
  assert.equal(restored.placements[0].groupId, restoredGroup.id)
  assert.equal(restored.placements[1].groupId, restoredGroup.id)

  assert.equal(restored.memos.length, 1)
  const [restoredMemo] = restored.memos
  assert.equal(restoredMemo.projectId, restored.project.id)
  assert.equal(restoredMemo.placementId, undefined)
  assert.equal(restoredMemo.side, undefined)
  assert.equal(restoredMemo.hidden, undefined)
  assert.equal(restoredMemo.x, 260)
  assert.equal(restoredMemo.y, 30)
  assert.equal(restoredMemo.zIndex, 5)
  assert.equal(restoredMemo.width, 180)
  assert.equal(restoredMemo.height, 96)
  assert.equal(restoredMemo.fontSize, 20)
  assert.equal(restoredMemo.backgroundColor, "#2A6BCD")
  assert.equal(readMemoBodies(restored.memoUpdates).get(restoredMemo.id), body)

  assert.deepEqual(new Uint8Array(await restored.assets[0].original.arrayBuffer()), originalA)
  assert.deepEqual(new Uint8Array(await restored.assets[1].original.arrayBuffer()), originalB)
})

test("zip v2 backward compatibility drops empty hidden memos, detaches remaining memos, and backfills registrationOrder", async () => {
  const crop = { x: 10, y: 5, width: 80, height: 70 }
  const updatedAt = 1_783_000_000_123
  const legacyV2 = {
    format,
    version: 2,
    title: "이전 프로젝트 v2",
    assets: [
      { id: "a1", mimeType: "image/png", originalWidth: 100, originalHeight: 80 },
      { id: "a2", mimeType: "image/png", originalWidth: 120, originalHeight: 90 },
      { id: "a3", mimeType: "image/png", originalWidth: 100, originalHeight: 80 },
    ],
    placements: [
      { id: "p-high", assetId: "a2", x: 100, y: 20, width: 120, height: 90, zIndex: 5, quality: 100, opacity: 60 },
      { id: "p-low", assetId: "a1", x: 10, y: 15, width: 80, height: 70, zIndex: 1, quality: 90, keepRatio: false, crop, updatedAt },
      { id: "p-mid", assetId: "a3", x: 240, y: 40, width: 100, height: 80, zIndex: 3, quality: 100 },
    ],
    memos: [
      { id: "m-drop", placementId: "p-mid", side: "bottom", width: 100, height: 40, body: "   ", hidden: true },
      { id: "m-hidden-body", placementId: "p-low", side: "right", width: 110, height: 50, body: "숨김이지만 내용 있음", hidden: true, fontSize: 18, backgroundColor: "#FFE4B5" },
      { id: "m-visible-empty", placementId: "p-high", side: "bottom", width: 120, height: 48, body: "", hidden: false },
    ],
  }

  const parsed = parseManifest(legacyV2, format, version)
  assert.equal(parsed.sourceVersion, 2)
  assert.deepEqual(parsed.groups, [])
  assert.equal(parsed.placements[0].registrationOrder, 3)
  assert.equal(parsed.placements[1].registrationOrder, 1)
  assert.equal(parsed.placements[2].registrationOrder, 2)
  assert.deepEqual(parsed.placements[1].crop, crop)
  assert.equal(parsed.placements[1].keepRatio, false)
  assert.equal(parsed.placements[1].updatedAt, updatedAt)
  assert.deepEqual(parsed.placements[0].border, defaultBorderStyle)

  const originals = [assetA.original, assetB.original, assetA.original]
  const restored = await restoreDocument(parsed, async (index) => originals[index])

  assert.deepEqual(restored.groups, [])
  assert.equal(restored.placements[0].registrationOrder, 3)
  assert.equal(restored.placements[0].opacity, 60)
  assert.equal(restored.placements[1].registrationOrder, 1)
  assert.deepEqual(restored.placements[1].crop, crop)
  assert.equal(restored.placements[1].updatedAt, updatedAt)
  assert.equal(restored.placements[2].registrationOrder, 2)

  assert.equal(restored.memos.length, 2)
  const expectedHiddenBodyRect = attachedMemoRect(restored.placements[1], { width: 110, height: 50, side: "right" })
  const expectedVisibleEmptyRect = attachedMemoRect(restored.placements[0], { width: 120, height: 48, side: "bottom" })

  const [firstMemo, secondMemo] = restored.memos
  assert.equal(firstMemo.placementId, undefined)
  assert.equal(firstMemo.side, undefined)
  assert.equal(firstMemo.hidden, undefined)
  assert.deepEqual(
    { x: firstMemo.x, y: firstMemo.y, width: firstMemo.width, height: firstMemo.height },
    expectedHiddenBodyRect,
  )
  assert.equal(firstMemo.fontSize, 18)
  assert.equal(firstMemo.backgroundColor, "#FFE4B5")
  assert.equal(readMemoBodies(restored.memoUpdates).get(firstMemo.id), "숨김이지만 내용 있음")

  assert.equal(secondMemo.placementId, undefined)
  assert.equal(secondMemo.side, undefined)
  assert.equal(secondMemo.hidden, undefined)
  assert.deepEqual(
    { x: secondMemo.x, y: secondMemo.y, width: secondMemo.width, height: secondMemo.height },
    expectedVisibleEmptyRect,
  )
  assert.equal(readMemoBodies(restored.memoUpdates).get(secondMemo.id), undefined)
  assert.ok((firstMemo.zIndex ?? 0) > 5)
  assert.ok((secondMemo.zIndex ?? 0) > (firstMemo.zIndex ?? 0))
})

test("zip v1 backward compatibility ignores v2 crop fields and converts attached memos", async () => {
  const legacyV1 = {
    format,
    version: 1,
    title: "이전 프로젝트 v1",
    assets: [{ id: "a1", mimeType: "image/png", originalWidth: 100, originalHeight: 80 }],
    placements: [
      {
        id: "p1",
        assetId: "a1",
        x: 20,
        y: 30,
        width: 100,
        height: 80,
        zIndex: 0,
        quality: 100,
        keepRatio: false,
        crop: { x: 10, y: 10, width: 50, height: 40 },
      },
    ],
    memos: [{ id: "m1", placementId: "p1", side: "top", width: 100, height: 36, body }],
  }

  const parsed = parseManifest(legacyV1, format, version)
  assert.equal(parsed.sourceVersion, 1)
  assert.equal(parsed.placements[0].crop, undefined)
  assert.equal(parsed.placements[0].keepRatio, undefined)
  assert.equal(parsed.placements[0].registrationOrder, 1)

  const restored = await restoreDocument(parsed, async () => assetA.original)
  assert.equal(Object.hasOwn(restored.placements[0], "updatedAt"), false)
  assert.equal(restored.memos.length, 1)
  const expectedRect = attachedMemoRect(restored.placements[0], { width: 100, height: 36, side: "top" })
  assert.deepEqual(
    { x: restored.memos[0].x, y: restored.memos[0].y, width: restored.memos[0].width, height: restored.memos[0].height },
    expectedRect,
  )
  assert.equal(readMemoBodies(restored.memoUpdates).get(restored.memos[0].id), body)
})

test("composite export excludes memos while thumbnailRequest includes standalone memos, groups, badges, and borders", () => {
  const images = exportImages(document)
  assert.equal(images.length, 2)
  assert.equal("memo" in images[0], false)
  assert.deepEqual(images[0].border, imageBorder)
  assert.equal(images[0].badge.label, "대표 컷")
  assert.equal(images[0].badge.kind, "image")

  const groups = exportGroups(document)
  assert.equal(groups.length, 1)
  assert.deepEqual(groups[0].border, groupBorder)
  assert.equal(groups[0].badge.label, "시안 묶음")
  assert.equal(groups[0].badge.kind, "group")

  const thumbnail = thumbnailRequest(document, thumbnailStyle)
  assert.ok(thumbnail)
  assert.equal(thumbnail.request.images.length, 2)
  assert.deepEqual(thumbnail.request.images[0].border, imageBorder)
  assert.equal(thumbnail.request.images[0].badge?.label, "대표 컷")
  assert.equal(thumbnail.request.groups?.length, 1)
  assert.deepEqual(thumbnail.request.groups?.[0].border, groupBorder)
  assert.equal(thumbnail.request.groups?.[0].badge.label, "시안 묶음")
  assert.equal(thumbnail.request.memos?.length, 1)
  assert.equal(thumbnail.request.memos?.[0].body, body)
  assert.equal(thumbnail.request.memos?.[0].backgroundColor, "#2A6BCD")
})

test("editable manifests reject unsupported versions, invalid group references, timestamps, and invalid layouts", () => {
  const saved = buildManifest(document)

  for (const badVersion of [0, 4, 99]) {
    assert.throws(() => parseManifest({ ...saved, version: badVersion }, format, version), UnsupportedArchiveVersion)
  }

  const orphanPlacement = {
    ...saved,
    placements: [{ ...saved.placements[0], groupId: "missing-group" }, saved.placements[1]],
  }
  assert.throws(() => parseManifest(orphanPlacement, format, version))

  const invalidLayout = {
    ...saved,
    groups: [{ ...saved.groups[0], layout: "diagonal" }],
  }
  assert.throws(() => parseManifest(invalidLayout, format, version))

  for (const updatedAt of ["2026-01-01", -1, 1.5, Number.MAX_SAFE_INTEGER + 1, null]) {
    const invalid = { ...saved, placements: [{ ...saved.placements[0], updatedAt }, saved.placements[1]] }
    assert.throws(() => parseManifest(invalid, format, version), `accepted ${String(updatedAt)}`)
  }
})

test("editable manifests retain committed timestamps and do not invent missing timestamps", async () => {
  const updatedAt = 1_783_000_000_123
  const withTimestamp = buildManifest({
    ...document,
    placements: [{ ...placementA, updatedAt }, placementB],
  })
  assert.equal(withTimestamp.placements[0].updatedAt, updatedAt)
  assert.equal(Object.hasOwn(withTimestamp.placements[1], "updatedAt"), false)

  const parsed = parseManifest(JSON.parse(JSON.stringify(withTimestamp)), format, version)
  const originals = [assetA.original, assetB.original]
  const restored = await restoreDocument(parsed, async (index) => originals[index])
  assert.equal(restored.placements[0].updatedAt, updatedAt)
  assert.equal(Object.hasOwn(restored.placements[1], "updatedAt"), false)
})

test("a tap at fractional canvas coordinates does not select an export area", () => {
  const point = { x: 15.5, y: 26.25 }
  assert.equal(requestBounds([], 0, { kind: "rectangle", points: [point, point] }), undefined)
  assert.deepEqual(requestBounds([], 0, {
    kind: "rectangle",
    points: [point, { x: 16, y: 27 }],
  }), { x: 15, y: 26, width: 1, height: 1 })
})

test("a moved and stretched crop keeps the same source pixels in composite image requests", () => {
  const crop = { x: 25, y: 10, width: 50, height: 60 }
  const frame = { x: 12, y: 40, width: 180, height: 90 }
  const cropped: ProjectDocument = {
    project,
    assets: [assetA],
    groups: [],
    placements: [{ ...placementA, groupId: undefined, ...frame, crop }],
    memos: [detachedMemo],
    memoUpdates: document.memoUpdates,
  }
  const [image] = exportImages(cropped)
  assert.deepEqual(image.rect, frame)
  assert.deepEqual(image.crop, crop)
  assert.equal("memo" in image, false)
})
