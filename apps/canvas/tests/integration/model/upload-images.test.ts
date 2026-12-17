import assert from "node:assert/strict"
import { test } from "vitest"

import {
  defaultBorderStyle,
  maximumQuality,
  nextRegistrationOrder,
  nextSceneZIndex,
  placeOriginal,
  validateAsset,
  validateDocument,
  type Asset,
  type ImageGroup,
  type Memo,
  type Placement,
  type ProjectDocument,
} from "@/entities/project/index"
import { uploadImages } from "@/features/edit-project/model/upload-images"

const projectId = "project-upload"

function imageFile(name: string) {
  return new File([new Uint8Array([1])], name, { type: "image/png" })
}

function uploadedImage(file: File, dimensions = { originalWidth: 100, originalHeight: 80 }) {
  return {
    id: file.name,
    name: file.name,
    original: file,
    mimeType: file.type,
    originalWidth: dimensions.originalWidth,
    originalHeight: dimensions.originalHeight,
  }
}

function createProjectCollector() {
  const assets: Asset[] = []
  const placements: Placement[] = []
  const groups: ImageGroup[] = []
  const memos: Memo[] = []

  async function saveImage(image: Omit<Asset, "projectId">) {
    const asset: Asset = { ...image, projectId }
    validateAsset(asset, projectId)
    const nextZ = nextSceneZIndex(placements, groups, memos)
    const registrationOrder = nextRegistrationOrder(placements)
    const placement = {
      ...placeOriginal(asset, nextZ - 1, maximumQuality, registrationOrder),
      zIndex: nextZ,
    }
    assets.push(asset)
    placements.push(placement)
  }

  function snapshot(): ProjectDocument {
    return {
      project: { id: projectId, title: "업로드 테스트", revision: 1, updatedAt: 0 },
      assets,
      groups,
      placements,
      memos,
      memoUpdates: [],
    }
  }

  return { assets, placements, memos, saveImage, snapshot }
}

test("single image upload assigns registrationOrder 1 without auto-creating an attached memo", async () => {
  const file = imageFile("single.png")
  const collector = createProjectCollector()

  const result = await uploadImages([file], async (selected) => uploadedImage(selected), collector.saveImage)

  assert.deepEqual(result, { lastAddedId: "single.png", failedNames: [] })
  assert.equal(collector.placements.length, 1)
  assert.equal(collector.placements[0].id, "single.png")
  assert.equal(collector.placements[0].registrationOrder, 1)
  assert.deepEqual(collector.placements[0].border, defaultBorderStyle)
  assert.deepEqual(collector.memos, [])
  validateDocument(collector.snapshot())
})

test("multiple selected images are saved in selection order with sequential registrationOrder and no auto-created memos", async () => {
  const files = [imageFile("first.png"), imageFile("second.png"), imageFile("third.png")]
  const collector = createProjectCollector()

  const result = await uploadImages(files, async (file) => uploadedImage(file), collector.saveImage)

  assert.deepEqual(result, { lastAddedId: "third.png", failedNames: [] })
  assert.deepEqual(
    collector.placements.map(({ id, registrationOrder }) => ({ id, registrationOrder })),
    [
      { id: "first.png", registrationOrder: 1 },
      { id: "second.png", registrationOrder: 2 },
      { id: "third.png", registrationOrder: 3 },
    ],
  )
  assert.deepEqual(collector.memos, [])
  validateDocument(collector.snapshot())
})

test("a read failure is reported without creating memos or skipping registrationOrder", async () => {
  const files = [imageFile("broken.png"), imageFile("saved.png")]
  const collector = createProjectCollector()

  const result = await uploadImages(files, async (file) => {
    if (file.name === "broken.png") throw new Error("Unreadable image")
    return uploadedImage(file)
  }, collector.saveImage)

  assert.deepEqual(result, { lastAddedId: "saved.png", failedNames: ["broken.png"] })
  assert.deepEqual(
    collector.placements.map(({ id, registrationOrder }) => ({ id, registrationOrder })),
    [{ id: "saved.png", registrationOrder: 1 }],
  )
  assert.deepEqual(collector.memos, [])
  validateDocument(collector.snapshot())
})

test("a save or asset validation failure is reported and later valid files keep sequential registrationOrder", async () => {
  const files = [imageFile("saved.png"), imageFile("invalid.png"), imageFile("rejected.png"), imageFile("later.png")]
  const collector = createProjectCollector()

  const result = await uploadImages(
    files,
    async (file) => file.name === "invalid.png"
      ? uploadedImage(file, { originalWidth: 0, originalHeight: 80 })
      : uploadedImage(file),
    async (image) => {
      if (image.id === "rejected.png") throw new Error("Storage failed")
      await collector.saveImage(image)
    },
  )

  assert.deepEqual(result, { lastAddedId: "later.png", failedNames: ["invalid.png", "rejected.png"] })
  assert.deepEqual(
    collector.placements.map(({ id, registrationOrder }) => ({ id, registrationOrder })),
    [
      { id: "saved.png", registrationOrder: 1 },
      { id: "later.png", registrationOrder: 2 },
    ],
  )
  assert.deepEqual(collector.memos, [])
  validateDocument(collector.snapshot())
})
