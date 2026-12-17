import type { BrowserContext, JSHandle, Page } from "@playwright/test"

import type { OpenContextFn } from "./controls.ts"

export type LegacySeedOptions = {
  version: 1 | 2 | 3 | 4
  corrupt?: boolean
  timestamp?: string
  project?: { id: string; title: string; revision: number }
  standaloneNonIntegerZMemo?: {
    id: string
    x: number
    y: number
    width: number
    height: number
    zIndex: number
  }
}

export type CanvasDatabaseSnapshot = {
  version: number
  stores: string[]
  memoIndexes: string[]
  placements: Record<string, unknown>[]
  memos: Record<string, unknown>[]
  groups: Record<string, unknown>[]
}

export type SeededProjectRow = {
  id: string
  title: string
  updatedAt: number
  createdAt?: number
  revision?: number
}

const databaseName = "canvas"
const defaultViewport = { width: 1440, height: 900 }
const defaultSeedPath = "/storage-upgrade-test"
const defaultImageSize = { width: 80, height: 60 }
const defaultImageColor = [36, 120, 165] as const
const defaultTimestamp = "2026-11-10T08:09:10.123Z"
const defaultProject = {
  id: "first-project",
  title: "이전 프로젝트",
  revision: 3,
}
const defaultAsset = {
  id: "first-image",
  mimeType: "image/png",
  originalWidth: defaultImageSize.width,
  originalHeight: defaultImageSize.height,
}
const defaultPlacement = {
  id: "first-placement",
  assetId: defaultAsset.id,
  x: 48,
  y: 30,
  width: 120,
  height: 90,
  zIndex: 0,
  quality: 73,
}
const defaultSecondPlacement = {
  id: "second-placement",
  assetId: defaultAsset.id,
  x: 220,
  y: 30,
  width: 120,
  height: 90,
  zIndex: 1,
  quality: 80,
}
const defaultMemo = {
  id: "first-memo",
  placementId: defaultPlacement.id,
  side: "bottom",
  width: 120,
  height: 72,
}
const defaultHiddenEmptyMemo = {
  id: "hidden-empty-memo",
  placementId: defaultSecondPlacement.id,
  side: "bottom",
  hidden: true,
  width: 120,
  height: 72,
}
const defaultInvalidProject = {
  id: "last-project",
  title: "복구할 프로젝트",
  updatedAt: "invalid timestamp",
  revision: 1,
}

export async function openSeedPage(
  openContext: OpenContextFn,
  options?: { path?: string; viewport?: { width: number; height: number } },
): Promise<{ context: BrowserContext; page: Page }> {
  const path = options?.path ?? defaultSeedPath
  const viewport = options?.viewport ?? defaultViewport
  const context = await openContext({ viewport, deviceScaleFactor: 1 })
  const page = await context.newPage()
  await context.route(`**${path}`, (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Seed</title>" }),
  )
  await page.goto(path)
  return { context, page }
}

export async function seedLegacyDatabase(
  page: Page,
  options: LegacySeedOptions,
): Promise<JSHandle<IDBDatabase>> {
  const { version } = options
  const corrupt = Boolean(options.corrupt)
  const timestamp = options.timestamp ?? defaultTimestamp
  const project = options.project ?? defaultProject
  const standaloneNonIntegerZMemo = options.standaloneNonIntegerZMemo

  const png =
    version === 1
      ? ""
      : await page.evaluate(
          ({ size, color }) => {
            const canvas = document.createElement("canvas")
            canvas.width = size.width
            canvas.height = size.height
            const context = canvas.getContext("2d")
            if (!context) throw new Error("Canvas 2D is unavailable")
            context.fillStyle = `rgb(${color.join(",")})`
            context.fillRect(0, 0, canvas.width, canvas.height)
            return canvas.toDataURL("image/png").split(",")[1] ?? ""
          },
          { size: defaultImageSize, color: defaultImageColor },
        )

  return page.evaluateHandle(
    (input) =>
      new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(input.dbName, input.version)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)
        request.onupgradeneeded = () => {
          const db = request.result
          const projects = db.createObjectStore("projects", { keyPath: "id" })
          projects.createIndex("updatedAt", "updatedAt")
          const updatedAt =
            input.version >= 3
              ? Date.parse(input.timestamp)
              : input.timestamp
          projects.add({ ...input.project, updatedAt })
          if (input.corrupt) {
            projects.add(input.invalidProject)
          }
          if (input.version < 2) return

          const assets = db.createObjectStore("assets", {
            keyPath: ["projectId", "id"],
          })
          const placements = db.createObjectStore("placements", {
            keyPath: "id",
          })
          placements.createIndex("projectOrder", ["projectId", "zIndex"])
          placements.createIndex("asset", ["projectId", "assetId"])
          const memos = db.createObjectStore("memos", { keyPath: "id" })
          memos.createIndex("placement", "placementId", { unique: true })
          if (input.version >= 4) {
            db.createObjectStore("memoUpdates", {
              keyPath: ["memoId", "updateId"],
            })
          }

          const bytes = Uint8Array.from(atob(input.png), (byte) =>
            byte.charCodeAt(0),
          )
          const original = new Blob([bytes], { type: input.asset.mimeType })
          assets.add({
            ...input.asset,
            original,
            projectId: input.project.id,
          })
          placements.add({
            ...input.placement,
            projectId: input.project.id,
          })
          placements.add({
            ...input.secondPlacement,
            projectId: input.project.id,
          })
          memos.add(input.memo)
          memos.add(input.hiddenEmptyMemo)
          if (input.standaloneNonIntegerZMemo) {
            memos.add({
              ...input.standaloneNonIntegerZMemo,
              projectId: input.project.id,
            })
          }
        }
      }),
    {
      dbName: databaseName,
      version,
      corrupt,
      timestamp,
      project,
      asset: defaultAsset,
      placement: defaultPlacement,
      secondPlacement: defaultSecondPlacement,
      memo: defaultMemo,
      hiddenEmptyMemo: defaultHiddenEmptyMemo,
      invalidProject: defaultInvalidProject,
      standaloneNonIntegerZMemo,
      png,
    },
  )
}

export async function inspectCanvasDatabase(
  page: Page,
): Promise<CanvasDatabaseSnapshot> {
  return page.evaluate(
    (dbName) =>
      new Promise<CanvasDatabaseSnapshot>((resolve, reject) => {
        const request = indexedDB.open(dbName)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const stores = Array.from(db.objectStoreNames).sort()
          const targetStores = ["placements", "memos", "groups"].filter(
            (name) => db.objectStoreNames.contains(name),
          )
          if (targetStores.length === 0) {
            const snapshot: CanvasDatabaseSnapshot = {
              version: db.version,
              stores,
              memoIndexes: [],
              placements: [],
              memos: [],
              groups: [],
            }
            db.close()
            resolve(snapshot)
            return
          }

          const tx = db.transaction(targetStores)
          const placementsReq = targetStores.includes("placements")
            ? tx.objectStore("placements").getAll()
            : undefined
          const memosReq = targetStores.includes("memos")
            ? tx.objectStore("memos").getAll()
            : undefined
          const groupsReq = targetStores.includes("groups")
            ? tx.objectStore("groups").getAll()
            : undefined
          const memoIndexes = targetStores.includes("memos")
            ? Array.from(tx.objectStore("memos").indexNames).sort()
            : []

          tx.oncomplete = () => {
            resolve({
              version: db.version,
              stores,
              memoIndexes,
              placements: (placementsReq?.result ?? []) as Record<
                string,
                unknown
              >[],
              memos: (memosReq?.result ?? []) as Record<string, unknown>[],
              groups: (groupsReq?.result ?? []) as Record<string, unknown>[],
            })
            db.close()
          }
          tx.onabort = () => {
            db.close()
            reject(tx.error)
          }
          tx.onerror = () => {
            db.close()
            reject(tx.error)
          }
        }
      }),
    databaseName,
  )
}

export async function seedDatedProjects(
  page: Page,
  rows: readonly SeededProjectRow[],
): Promise<void> {
  await page.evaluate(
    async ({ dbName, entries }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(dbName)
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)
      })
      try {
        const tx = db.transaction("projects", "readwrite")
        const store = tx.objectStore("projects")
        for (const row of entries) {
          const record: {
            id: string
            title: string
            updatedAt: number
            revision: number
            createdAt?: number
          } = {
            id: row.id,
            title: row.title,
            updatedAt: row.updatedAt,
            revision: row.revision ?? 0,
          }
          if (row.createdAt !== undefined) {
            record.createdAt = row.createdAt
          }
          store.put(record)
        }
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(tx.error)
          tx.onerror = () => reject(tx.error)
        })
      } finally {
        db.close()
      }
    },
    { dbName: databaseName, entries: [...rows] },
  )
}
