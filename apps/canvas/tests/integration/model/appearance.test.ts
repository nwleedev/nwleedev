import assert from "node:assert/strict"
import { test } from "vitest"

import {
  createDetachedMemo,
  defaultBorderStyle,
  placeOriginal,
  validateDocument,
  type BorderStyle,
  type ImageGroup,
  type ProjectDocument,
} from "@/entities/project/index"
import { exportGroups, exportImages, exportStandaloneMemos } from "@/features/export-image/model/request"
import { buildManifest, format, version } from "@/features/project-archive/model/manifest"
import { parseManifest } from "@/features/project-archive/model/parse-manifest"
import { restoreDocument } from "@/features/project-archive/model/restore-document"

const project = { id: "project", title: "참고 이미지", revision: 1, updatedAt: 0 }
const original = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })
const asset = {
  id: "photo",
  projectId: project.id,
  mimeType: "image/png",
  originalWidth: 80,
  originalHeight: 60,
  original,
}
const group: ImageGroup = {
  id: "group-1",
  projectId: project.id,
  order: 1,
  zIndex: 0,
  border: { ...defaultBorderStyle },
}
const placement = {
  ...placeOriginal(asset, undefined, 100, 1),
  groupId: group.id,
}
const memo = createDetachedMemo("memo", project.id, { x: 120, y: 40 }, 1)
const document: ProjectDocument = {
  project,
  assets: [asset],
  groups: [group],
  placements: [placement],
  memos: [memo],
  memoUpdates: [],
}

test("new and omitted appearance records default to opaque images, default borders, numeric badges, and white memos", () => {
  validateDocument(document)
  const [image] = exportImages(document)
  const [exportedGroup] = exportGroups(document)
  const [exportedMemo] = exportStandaloneMemos(document)
  assert.equal(image.opacity, 1)
  assert.deepEqual(image.border, defaultBorderStyle)
  assert.equal(image.badge.label, "1")
  assert.deepEqual(exportedGroup.border, defaultBorderStyle)
  assert.equal(exportedGroup.badge.label, "그룹 1")
  assert.equal(exportedMemo.backgroundColor, "#FFFFFF")
  assert.strictEqual(image.original, original)

  const minimalPlacement = { ...placement }
  const minimalGroup = { ...group }
  const minimalMemo = { ...memo }
  Reflect.deleteProperty(minimalPlacement, "opacity")
  Reflect.deleteProperty(minimalPlacement, "border")
  Reflect.deleteProperty(minimalGroup, "border")
  Reflect.deleteProperty(minimalMemo, "backgroundColor")
  const minimal: ProjectDocument = {
    ...document,
    groups: [minimalGroup],
    placements: [minimalPlacement],
    memos: [minimalMemo],
  }
  validateDocument(minimal)
  assert.equal(exportImages(minimal)[0].opacity, 1)
  assert.deepEqual(exportImages(minimal)[0].border, defaultBorderStyle)
  assert.deepEqual(exportGroups(minimal)[0].border, defaultBorderStyle)
  assert.equal(exportStandaloneMemos(minimal)[0].backgroundColor, "#FFFFFF")
})

test("image opacity accepts whole percentages from 0 through 100 and rejects invalid values", () => {
  for (const opacity of [0, 1, 50, 99, 100]) {
    const candidate: ProjectDocument = { ...document, placements: [{ ...placement, opacity }] }
    validateDocument(candidate)
    assert.equal(exportImages(candidate)[0].opacity, opacity / 100)
  }

  for (const opacity of [-1, 100.1, 101, NaN, Infinity, "50", null]) {
    const candidate = { ...document, placements: [{ ...placement, opacity: opacity as number }] }
    assert.throws(() => validateDocument(candidate), `accepted ${String(opacity)}`)
  }
})

test("image and group borders validate enabled flag, width range 1 through 10, and six-digit hex color", () => {
  const validBorders: BorderStyle[] = [
    { enabled: true, width: 1, color: "#000000" },
    { enabled: false, width: 10, color: "#a1B2c3" },
  ]
  for (const border of validBorders) {
    const candidate: ProjectDocument = {
      ...document,
      groups: [{ ...group, border }],
      placements: [{ ...placement, border }],
    }
    validateDocument(candidate)
    assert.deepEqual(exportImages(candidate)[0].border, border)
    assert.deepEqual(exportGroups(candidate)[0].border, border)
  }

  const invalidBorders = [
    { enabled: true, width: 0, color: "#000000" },
    { enabled: true, width: 11, color: "#000000" },
    { enabled: true, width: 2.5, color: "#000000" },
    { enabled: true, width: 2, color: "#FFF" },
    { enabled: "yes", width: 2, color: "#000000" },
  ]
  for (const border of invalidBorders) {
    assert.throws(() => validateDocument({
      ...document,
      placements: [{ ...placement, border: border as BorderStyle }],
    }))
    assert.throws(() => validateDocument({
      ...document,
      groups: [{ ...group, border: border as BorderStyle }],
    }))
  }
})

test("detached memo background accepts opaque six-digit HEX and rejects other colors", () => {
  for (const backgroundColor of ["#000000", "#12aBcD", "#FFFFFF"]) {
    const candidate: ProjectDocument = { ...document, memos: [{ ...memo, backgroundColor }] }
    validateDocument(candidate)
    assert.equal(exportStandaloneMemos(candidate)[0].backgroundColor?.toUpperCase(), backgroundColor.toUpperCase())
  }

  for (const backgroundColor of ["#FFF", "#FFFFFFFF", "transparent", "#GG0000", "#12345", "#1234567", "#12345680", "#123456 ", "", null]) {
    const candidate = { ...document, memos: [{ ...memo, backgroundColor: backgroundColor as string }] }
    assert.throws(() => validateDocument(candidate), `accepted ${String(backgroundColor)}`)
  }
})

test("zip v3 archive round-trips opacity, borders, labels, and detached memo color while rejecting invalid settings", async () => {
  const imageBorder: BorderStyle = { enabled: true, width: 4, color: "#112233" }
  const groupBorder: BorderStyle = { enabled: false, width: 7, color: "#445566" }
  const styled: ProjectDocument = {
    ...document,
    groups: [{ ...group, label: "배경 참고", border: groupBorder }],
    placements: [{ ...placement, opacity: 45, label: "하늘 톤", border: imageBorder }],
    memos: [{ ...memo, backgroundColor: "#2A6BCD" }],
  }

  const saved = buildManifest(styled)
  const parsed = parseManifest(JSON.parse(JSON.stringify(saved)), format, version)
  const restored = await restoreDocument(parsed, async () => original)

  const [restoredImage] = exportImages(restored)
  const [restoredGroup] = exportGroups(restored)
  const [restoredMemo] = exportStandaloneMemos(restored)

  assert.equal(restored.placements[0].opacity, 45)
  assert.equal(restoredImage.opacity, 0.45)
  assert.deepEqual(restoredImage.border, imageBorder)
  assert.equal(restoredImage.badge.label, "하늘 톤")
  assert.deepEqual(restoredGroup.border, groupBorder)
  assert.equal(restoredGroup.badge.label, "배경 참고")
  assert.equal(restoredMemo.backgroundColor, "#2A6BCD")

  for (const opacity of [-1, 50.5, 101, "50", null]) {
    const invalid = { ...saved, placements: [{ ...saved.placements[0], opacity }] }
    assert.throws(() => parseManifest(invalid, format, version), `accepted opacity ${String(opacity)}`)
  }
  for (const backgroundColor of ["#FFF", "#FFFFFFFF", "#GG0000", "transparent", null]) {
    const invalid = { ...saved, memos: [{ ...saved.memos[0], backgroundColor }] }
    assert.throws(() => parseManifest(invalid, format, version), `accepted background ${String(backgroundColor)}`)
  }
  const invalidPlacementBorder = {
    ...saved,
    placements: [{ ...saved.placements[0], border: { enabled: true, width: 0, color: "#000000" } }],
  }
  assert.throws(() => parseManifest(invalidPlacementBorder, format, version))
  const invalidGroupBorder = {
    ...saved,
    groups: [{ ...saved.groups[0], border: { enabled: true, width: 3, color: "red" } }],
  }
  assert.throws(() => parseManifest(invalidGroupBorder, format, version))
})

test("zip v1 and v2 archives preserve legacy opacity and memo color while assigning default image borders", async () => {
  for (const legacyVersion of [1, 2] as const) {
    const legacyManifest = {
      format,
      version: legacyVersion,
      title: `구버전 ${legacyVersion}`,
      assets: [{ id: "a1", mimeType: "image/png", originalWidth: 80, originalHeight: 60 }],
      placements: [{ id: "p1", assetId: "a1", x: 0, y: 0, width: 80, height: 60, zIndex: 0, quality: 100, opacity: 35 }],
      memos: [{ id: "m1", placementId: "p1", side: "bottom", width: 80, height: 40, body: "메모", backgroundColor: "#ABCDEF" }],
    }
    const parsed = parseManifest(legacyManifest, format, version)
    const restored = await restoreDocument(parsed, async () => original)
    const [restoredImage] = exportImages(restored)
    const [restoredMemo] = exportStandaloneMemos(restored)
    assert.equal(restored.placements[0].opacity, 35)
    assert.equal(restoredImage.opacity, 0.35)
    assert.deepEqual(restoredImage.border, defaultBorderStyle)
    assert.equal(restoredImage.badge.label, "1")
    assert.equal(restoredMemo.backgroundColor, "#ABCDEF")
  }
})
