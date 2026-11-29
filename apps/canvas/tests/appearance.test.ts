import assert from "node:assert/strict"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

import type { ProjectDocument } from "../src/entities/project/index.ts"

const root = fileURLToPath(new URL("../", import.meta.url))
const server = await createServer({ root, server: { middlewareMode: true, ws: false } })
after(() => server.close())

const { attachMemo, placeOriginal, validateDocument } = await server.ssrLoadModule("/src/entities/project/index.ts") as typeof import("../src/entities/project/index.ts")
const { exportImages } = await server.ssrLoadModule("/src/features/export-image/model/request.ts") as typeof import("../src/features/export-image/model/request.ts")

const project = { id: "project", title: "참고 이미지", revision: 1, updatedAt: 0 }
const original = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" })
const asset = { id: "photo", projectId: project.id, mimeType: "image/png", originalWidth: 80, originalHeight: 60, original }
const placement = placeOriginal(asset, undefined, 100)
const memo = attachMemo("memo", placement)
const document: ProjectDocument = { project, assets: [asset], placements: [placement], memos: [memo], memoUpdates: [] }

test("new and older records use fully opaque images and white memo backgrounds", () => {
  validateDocument(document)
  const [image] = exportImages(document)
  assert.equal(image.opacity, 1)
  assert.equal(image.memo?.backgroundColor, "#FFFFFF")
  assert.strictEqual(image.original, original)

  const olderPlacement = { ...placement }
  const olderMemo = { ...memo }
  Reflect.deleteProperty(olderPlacement, "opacity")
  Reflect.deleteProperty(olderMemo, "backgroundColor")
  const older: ProjectDocument = { ...document, placements: [olderPlacement], memos: [olderMemo] }
  validateDocument(older)
  const [olderImage] = exportImages(older)
  assert.equal(olderImage.opacity, 1)
  assert.equal(olderImage.memo?.backgroundColor, "#FFFFFF")
})

test("image opacity accepts whole percentages from 0 through 100", () => {
  for (const opacity of [0, 1, 50, 99, 100]) {
    const candidate: ProjectDocument = { ...document, placements: [{ ...placement, opacity }] }
    validateDocument(candidate)
    assert.equal(exportImages(candidate)[0].opacity, opacity / 100)
  }
})

test("image opacity rejects values outside whole percentages", () => {
  for (const opacity of [-1, 100.1, 101, NaN, Infinity, "50", null]) {
    const candidate = { ...document, placements: [{ ...placement, opacity: opacity as number }] }
    assert.throws(() => validateDocument(candidate), `accepted ${String(opacity)}`)
  }
})

test("memo background accepts opaque six-digit HEX and rejects other colors", () => {
  for (const backgroundColor of ["#000000", "#12aBcD", "#FFFFFF"]) {
    const candidate: ProjectDocument = { ...document, memos: [{ ...memo, backgroundColor }] }
    validateDocument(candidate)
    assert.equal(exportImages(candidate)[0].memo?.backgroundColor?.toUpperCase(), backgroundColor.toUpperCase())
  }

  for (const backgroundColor of ["#FFF", "#FFFFFFFF", "transparent", "#GG0000", "#12345", "#1234567", "#12345680", "#123456 ", "", null]) {
    const candidate = { ...document, memos: [{ ...memo, backgroundColor: backgroundColor as string }] }
    assert.throws(() => validateDocument(candidate), `accepted ${String(backgroundColor)}`)
  }
})
