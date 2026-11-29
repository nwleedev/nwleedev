import assert from "node:assert/strict"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

import type { Memo, ProjectDocument } from "../src/entities/project/index.ts"

const root = fileURLToPath(new URL("../", import.meta.url))
const server = await createServer({ root, server: { middlewareMode: true, ws: false } })
after(() => server.close())

const { exportImages, requestBounds } = await server.ssrLoadModule("/src/features/export-image/model/request.ts") as typeof import("../src/features/export-image/model/request.ts")
const { buildManifest, format, version } = await server.ssrLoadModule("/src/features/project-archive/model/manifest.ts") as typeof import("../src/features/project-archive/model/manifest.ts")
const { parseManifest } = await server.ssrLoadModule("/src/features/project-archive/model/parse-manifest.ts") as typeof import("../src/features/project-archive/model/parse-manifest.ts")
const { restoreDocument } = await server.ssrLoadModule("/src/features/project-archive/model/restore-document.ts") as typeof import("../src/features/project-archive/model/restore-document.ts")
const { createMemoText } = await server.ssrLoadModule("/src/entities/project/index.ts") as typeof import("../src/entities/project/index.ts")

const original = new Uint8Array([1])
const project = { id: "project", title: "참고 이미지", revision: 1, updatedAt: 0 }
const asset = { id: "photo", projectId: project.id, mimeType: "image/png", originalWidth: 100, originalHeight: 80, original: new Blob([original]) }
const placement = { id: "image", assetId: asset.id, projectId: project.id, x: 0, y: 0, width: 100, height: 80, quality: 100, zIndex: 0 }
const memo: Memo = { id: "memo", placementId: placement.id, side: "bottom", width: 100, height: 40 }
const body = "붉은 암벽과 푸른 그림자"
const memoText = createMemoText()
memoText.replace(0, 0, body)
const payload = memoText.takeUpdate()
assert.ok(payload)
const memoUpdates = [{ memoId: memo.id, updateId: "update", payload }]
memoText.destroy()
const document: ProjectDocument = { project, assets: [asset], placements: [placement], memos: [memo], memoUpdates }

test("a hidden memo does not extend the image export or reach the renderer", () => {
  const hidden = { ...document, memos: [{ ...memo, hidden: true }] }
  const images = exportImages(hidden)
  assert.equal(images[0].memo, undefined)
  assert.deepEqual(requestBounds(images, 0), { x: 0, y: 0, width: 100, height: 80 })
  assert.equal(exportImages(document)[0].memo?.body, body)
  assert.deepEqual(requestBounds(exportImages(document), 0), { x: 0, y: 0, width: 100, height: 120 })
})

test("the archive manifest retains hidden memo data and reads older visible memos", () => {
  const hidden = { ...document, memos: [{ ...memo, hidden: true }] }
  const restored = parseManifest(JSON.parse(JSON.stringify(buildManifest(hidden))), format, version)
  assert.deepEqual(restored.memos[0], { ...memo, body, hidden: true })

  const older = parseManifest(JSON.parse(JSON.stringify(buildManifest(document))), format, version)
  assert.equal(older.memos[0].hidden, undefined)
  const restoredDocument = { ...document, memos: older.memos }
  assert.equal(exportImages(restoredDocument)[0].memo?.body, body)
})

test("editable manifests restore image opacity and hidden memo color without changing original bytes", async () => {
  const colored = {
    ...document,
    placements: [{ ...placement, opacity: 35 }],
    memos: [{ ...memo, hidden: true, backgroundColor: "#2A6BCD" }],
  }
  const saved = buildManifest(colored)
  assert.equal(saved.placements[0].opacity, 35)
  assert.equal(saved.memos[0].backgroundColor, "#2A6BCD")

  const parsed = parseManifest(JSON.parse(JSON.stringify(saved)), format, version)
  const restored = await restoreDocument(parsed, async () => asset.original)
  assert.equal(restored.placements[0].opacity, 35)
  assert.equal(restored.memos[0].backgroundColor, "#2A6BCD")
  assert.equal(restored.memos[0].hidden, true)
  assert.equal(exportImages(restored)[0].memo, undefined)
  assert.deepEqual(new Uint8Array(await restored.assets[0].original.arrayBuffer()), original)
})

test("editable manifests without appearance settings keep opaque images and white memos", async () => {
  const saved = buildManifest(document)
  const parsed = parseManifest(JSON.parse(JSON.stringify(saved)), format, version)
  const restored = await restoreDocument(parsed, async () => asset.original)
  const [image] = exportImages(restored)
  assert.equal(image.opacity, 1)
  assert.equal(image.memo?.backgroundColor, "#FFFFFF")
})

test("editable manifests reject invalid appearance settings", () => {
  const saved = buildManifest(document)
  for (const opacity of [-1, 50.5, 101, "50", null]) {
    const invalid = { ...saved, placements: [{ ...saved.placements[0], opacity }] }
    assert.throws(() => parseManifest(invalid, format, version), `accepted opacity ${String(opacity)}`)
  }
  for (const backgroundColor of ["#FFF", "#FFFFFFFF", "#GG0000", "transparent", null]) {
    const invalid = { ...saved, memos: [{ ...saved.memos[0], backgroundColor }] }
    assert.throws(() => parseManifest(invalid, format, version), `accepted background ${String(backgroundColor)}`)
  }
})

test("editable manifests retain saved crop and accept version 1 placements", () => {
  const crop = { x: 25, y: 0, width: 75, height: 80 }
  const cropped = { ...placement, x: 25, width: 75, keepRatio: false, crop }
  const fresh = buildManifest({ ...document, placements: [cropped] })
  assert.equal(fresh.version, 2)
  const restored = parseManifest(JSON.parse(JSON.stringify(fresh)), format, version)
  assert.deepEqual(restored.placements[0].crop, crop)
  assert.equal(restored.placements[0].keepRatio, false)
  const legacy = { ...buildManifest(document), version: 1 }
  assert.equal(parseManifest(legacy, format, version).placements[0].crop, undefined)
})

test("editable manifests retain each committed image timestamp through import", async () => {
  const updatedAt = 1_783_000_000_123
  const saved = buildManifest({ ...document, placements: [{ ...placement, updatedAt }] })
  assert.equal(saved.placements[0].updatedAt, updatedAt)

  const parsed = parseManifest(JSON.parse(JSON.stringify(saved)), format, version)
  assert.equal(parsed.placements[0].updatedAt, updatedAt)

  const restored = await restoreDocument(parsed, async () => asset.original)
  assert.equal(restored.placements[0].updatedAt, updatedAt)
})

test("older editable manifests do not invent image timestamps", async () => {
  const saved = buildManifest(document)
  assert.equal(Object.hasOwn(saved.placements[0], "updatedAt"), false)

  const parsed = parseManifest(JSON.parse(JSON.stringify(saved)), format, version)
  assert.equal(Object.hasOwn(parsed.placements[0], "updatedAt"), false)

  const restored = await restoreDocument(parsed, async () => asset.original)
  assert.equal(Object.hasOwn(restored.placements[0], "updatedAt"), false)
})

test("editable manifests reject invalid included image timestamps", () => {
  const saved = buildManifest(document)
  for (const updatedAt of ["2026-01-01", -1, 1.5, Number.MAX_SAFE_INTEGER + 1, null]) {
    const invalid = { ...saved, placements: [{ ...saved.placements[0], updatedAt }] }
    assert.throws(() => parseManifest(invalid, format, version), `accepted ${String(updatedAt)}`)
  }
})

test("a tap at fractional canvas coordinates does not select an export area", () => {
  const point = { x: 15.5, y: 26.25 }
  assert.equal(requestBounds([], 0, { kind: "rectangle", points: [point, point] }), undefined)
  assert.deepEqual(requestBounds([], 0, {
    kind: "rectangle",
    points: [point, { x: 16, y: 27 }],
  }), { x: 15, y: 26, width: 1, height: 1 })
})

test("a moved and stretched crop keeps the same source pixels in image and card requests", () => {
  const crop = { x: 25, y: 10, width: 50, height: 60 }
  const frame = { x: 12, y: 40, width: 180, height: 90 }
  const cropped = { ...document, placements: [{ ...placement, ...frame, crop }] }
  const [image] = exportImages(cropped)
  const [card] = exportImages(cropped, { includeMemos: false })
  assert.deepEqual(image.rect, frame)
  assert.deepEqual(image.crop, crop)
  assert.deepEqual(card.crop, image.crop)
  assert.equal(card.memo, undefined)
})
