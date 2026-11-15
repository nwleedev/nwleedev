import assert from "node:assert/strict"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

const root = fileURLToPath(new URL("../", import.meta.url))
const server = await createServer({ root, server: { middlewareMode: true, ws: false } })
after(() => server.close())

const { uploadImages } = await server.ssrLoadModule("/src/features/edit-project/model/upload-images.ts") as typeof import("../src/features/edit-project/model/upload-images.ts")

function imageFile(name: string) {
  return new File([new Uint8Array([1])], name, { type: "image/png" })
}

function uploadedImage(file: File) {
  return {
    id: file.name,
    name: file.name,
    original: file,
    mimeType: file.type,
    originalWidth: 1,
    originalHeight: 1,
  }
}

test("one selected image is saved with its memo visible", async () => {
  const file = imageFile("single.png")
  const saved: Array<{ id: string, memoVisible: boolean }> = []

  const result = await uploadImages([file], async (selected) => uploadedImage(selected), async (image, memoVisible) => {
    saved.push({ id: image.id, memoVisible })
  })

  assert.deepEqual(saved, [{ id: "single.png", memoVisible: true }])
  assert.deepEqual(result, { lastAddedId: "single.png", failedNames: [] })
})

test("multiple selected images are read and saved in order with their memos hidden", async () => {
  const files = [imageFile("first.png"), imageFile("second.png"), imageFile("third.png")]
  const events: string[] = []

  const result = await uploadImages(files, async (file) => {
    events.push(`read ${file.name}`)
    return uploadedImage(file)
  }, async (image, memoVisible) => {
    events.push(`save ${image.id} ${memoVisible}`)
  })

  assert.deepEqual(events, [
    "read first.png", "save first.png false",
    "read second.png", "save second.png false",
    "read third.png", "save third.png false",
  ])
  assert.deepEqual(result, { lastAddedId: "third.png", failedNames: [] })
})

test("a read failure does not make the only saved image visible", async () => {
  const files = [imageFile("broken.png"), imageFile("saved.png")]
  const saved: Array<{ id: string, memoVisible: boolean }> = []

  const result = await uploadImages(files, async (file) => {
    if (file.name === "broken.png") throw new Error("Unreadable image")
    return uploadedImage(file)
  }, async (image, memoVisible) => {
    saved.push({ id: image.id, memoVisible })
  })

  assert.deepEqual(saved, [{ id: "saved.png", memoVisible: false }])
  assert.deepEqual(result, { lastAddedId: "saved.png", failedNames: ["broken.png"] })
})

test("a save failure is reported and later files are still saved", async () => {
  const files = [imageFile("saved.png"), imageFile("rejected.png"), imageFile("later.png")]
  const saved: Array<{ id: string, memoVisible: boolean }> = []

  const result = await uploadImages(files, async (file) => uploadedImage(file), async (image, memoVisible) => {
    if (image.id === "rejected.png") throw new Error("Storage failed")
    saved.push({ id: image.id, memoVisible })
  })

  assert.deepEqual(saved, [
    { id: "saved.png", memoVisible: false },
    { id: "later.png", memoVisible: false },
  ])
  assert.deepEqual(result, { lastAddedId: "later.png", failedNames: ["rejected.png"] })
})
