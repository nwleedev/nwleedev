import assert from "node:assert/strict"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

const root = fileURLToPath(new URL("../", import.meta.url))
const server = await createServer({ root, server: { middlewareMode: true, ws: false } })
after(() => server.close())

const { exportImages, requestBounds } = await server.ssrLoadModule("/src/features/export-image/model/request.ts")
const { buildManifest, format, version } = await server.ssrLoadModule("/src/app/composition/archive/manifest.ts")
const { parseManifest } = await server.ssrLoadModule("/src/app/composition/archive/parse-manifest.ts")
const { createMemoText } = await server.ssrLoadModule("/src/entities/project/index.ts")

const original = new Uint8Array([1])
const project = { id: "project", title: "참고 이미지", revision: 1, updatedAt: 0 }
const asset = { id: "photo", projectId: project.id, mimeType: "image/png", originalWidth: 100, originalHeight: 80, original: new Blob([original]) }
const placement = { id: "image", assetId: asset.id, projectId: project.id, x: 0, y: 0, width: 100, height: 80, quality: 100, zIndex: 0 }
const memo = { id: "memo", placementId: placement.id, side: "bottom", width: 100, height: 40 }
const body = "붉은 암벽과 푸른 그림자"
const memoText = createMemoText()
memoText.replace(0, 0, body)
const memoUpdates = [{ memoId: memo.id, updateId: "update", payload: memoText.takeUpdate() }]
memoText.destroy()
const document = { project, assets: [asset], placements: [placement], memos: [memo], memoUpdates }

test("a hidden memo does not extend the image export or reach the renderer", () => {
  const hidden = { ...document, memos: [{ ...memo, hidden: true }] }
  const images = exportImages(hidden)
  assert.equal(images[0].memo, undefined)
  assert.deepEqual(requestBounds(images, 0), { x: 0, y: 0, width: 100, height: 80 })
  assert.equal(exportImages(document)[0].memo.body, body)
  assert.deepEqual(requestBounds(exportImages(document), 0), { x: 0, y: 0, width: 100, height: 120 })
})

test("the archive manifest retains hidden memo data and reads older visible memos", () => {
  const hidden = { ...document, memos: [{ ...memo, hidden: true }] }
  const restored = parseManifest(JSON.parse(JSON.stringify(buildManifest(hidden))), format, version)
  assert.deepEqual(restored.memos[0], { ...memo, body, hidden: true })

  const older = parseManifest(JSON.parse(JSON.stringify(buildManifest(document))), format, version)
  assert.equal(older.memos[0].hidden, undefined)
  const restoredDocument = { ...document, memos: older.memos }
  assert.equal(exportImages(restoredDocument)[0].memo.body, body)
})

test("a tap at fractional canvas coordinates does not select an export area", () => {
  const point = { x: 15.5, y: 26.25 }
  assert.equal(requestBounds([], 0, { kind: "rectangle", points: [point, point] }), undefined)
  assert.deepEqual(requestBounds([], 0, {
    kind: "rectangle",
    points: [point, { x: 16, y: 27 }],
  }), { x: 15, y: 26, width: 1, height: 1 })
})
