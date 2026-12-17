import { openDB, type IDBPDatabase } from "idb"

import {
  attachedMemoRect,
  defaultBorderStyle,
  isValidProjectTitle,
  recordProjectEdit,
  validateProject,
  type CreateProject,
  type ListProjects,
  type Memo,
  type Placement,
  type ReadProject,
} from "@/entities/project"

import { projectChanges } from "./changes"
import { commitWrite } from "./commit-edit"
import { documentStorage } from "./document"
import { keyPrefix } from "./placement-records"
import type { Schema } from "./schema"

const databaseVersion = 5
const documentStoresVersion = 2
const timestampVersion = 3
const memoUpdatesVersion = 4
const groupsAndDetachedMemosVersion = 5

function abortUpgrade(transaction: { abort(): void }) {
  try {
    transaction.abort()
  } catch (abortError) {
    if (!(abortError instanceof DOMException && abortError.name === "InvalidStateError")) {
      throw abortError
    }
  }
}

function comparePlacementsByOrder(left: Placement, right: Placement) {
  if (left.zIndex !== right.zIndex) return left.zIndex - right.zIndex
  return left.id.localeCompare(right.id)
}

function isDetachedLegacyMemo(memo: Memo) {
  if (memo.placementId !== undefined || !memo.projectId) return false
  return typeof memo.x === "number" && typeof memo.y === "number"
}

export function composeProjects(name = "canvas") {
  let connection: Promise<IDBPDatabase<Schema>> | undefined

  function database() {
    connection ??= openDB<Schema>(name, databaseVersion, {
      async upgrade(db, oldVersion, _newVersion, transaction) {
        if (oldVersion < 1) {
          db.createObjectStore("projects", { keyPath: "id" }).createIndex("updatedAt", "updatedAt")
        }

        if (oldVersion < documentStoresVersion) {
          db.createObjectStore("assets", { keyPath: ["projectId", "id"] })
          const placements = db.createObjectStore("placements", { keyPath: "id" })
          placements.createIndex("projectOrder", ["projectId", "zIndex"])
          placements.createIndex("asset", ["projectId", "assetId"])
          db.createObjectStore("memos", { keyPath: "id" })
        }
        if (oldVersion < memoUpdatesVersion) {
          db.createObjectStore("memoUpdates", { keyPath: ["memoId", "updateId"] })
        }
        if (oldVersion > 0 && oldVersion < timestampVersion) {
          try {
            const projects = transaction.objectStore("projects")
            let cursor = await projects.openCursor()
            while (cursor) {
              const updatedAt: unknown = cursor.value.updatedAt
              if (typeof updatedAt !== "string") throw new Error("Invalid legacy timestamp")
              await cursor.update(validateProject({ ...cursor.value, updatedAt: Date.parse(updatedAt) }))
              cursor = await cursor.continue()
            }
          } catch (error) {
            abortUpgrade(transaction)
            throw error
          }
        }
        if (oldVersion < groupsAndDetachedMemosVersion) {
          if (!db.objectStoreNames.contains("groups")) {
            db.createObjectStore("groups", { keyPath: "id" }).createIndex("projectOrder", ["projectId", "zIndex"])
          }
          const memos = transaction.objectStore("memos")
          const legacyIndexNames: DOMStringList = memos.indexNames
          if (legacyIndexNames.contains("placement")) {
            (memos as unknown as { deleteIndex: (name: string) => void }).deleteIndex("placement")
          }
          if (!memos.indexNames.contains("projectOrder")) {
            memos.createIndex("projectOrder", ["projectId", "zIndex"])
          }

          if (oldVersion > 0) {
            try {
              const placementsStore = transaction.objectStore("placements")
              const memoUpdatesStore = transaction.objectStore("memoUpdates")
              const [allPlacements, allMemos, updateKeys] = await Promise.all([
                placementsStore.getAll(),
                memos.getAll(),
                memoUpdatesStore.getAllKeys(),
              ])

              const placementById = new Map<string, Placement>()
              const placementsByProject = new Map<string, Placement[]>()
              for (const placement of allPlacements) {
                placementById.set(placement.id, placement)
                const list = placementsByProject.get(placement.projectId)
                if (list) list.push(placement)
                else placementsByProject.set(placement.projectId, [placement])
              }

              for (const projectPlacements of placementsByProject.values()) {
                projectPlacements.sort(comparePlacementsByOrder)
                for (let index = 0; index < projectPlacements.length; index++) {
                  const placement = projectPlacements[index]
                  const nextPlacement: Placement = {
                    ...placement,
                    registrationOrder: index + 1,
                    border: placement.border ?? { ...defaultBorderStyle },
                  }
                  placementById.set(placement.id, nextPlacement)
                  await placementsStore.put(nextPlacement)
                }
              }

              const memoIdsWithUpdates = new Set(updateKeys.map(([memoId]) => memoId))
              for (const memo of allMemos) {
                if (isDetachedLegacyMemo(memo)) {
                  if (typeof memo.zIndex !== "number" || !Number.isSafeInteger(memo.zIndex)) {
                    const zIndex = typeof memo.zIndex === "number" && Number.isFinite(memo.zIndex)
                      ? Math.trunc(memo.zIndex)
                      : 0
                    await memos.put({ ...memo, zIndex })
                  }
                  continue
                }

                const placement = memo.placementId ? placementById.get(memo.placementId) : undefined
                if (!placement) {
                  await memoUpdatesStore.delete(keyPrefix(memo.id))
                  await memos.delete(memo.id)
                  continue
                }

                if (memo.hidden === true && !memoIdsWithUpdates.has(memo.id)) {
                  await memoUpdatesStore.delete(keyPrefix(memo.id))
                  await memos.delete(memo.id)
                  continue
                }

                const rect = attachedMemoRect(placement, memo)
                await memos.put({
                  id: memo.id,
                  projectId: placement.projectId,
                  x: rect.x,
                  y: rect.y,
                  zIndex: placement.zIndex + 1,
                  width: rect.width,
                  height: rect.height,
                  ...(memo.fontSize !== undefined ? { fontSize: memo.fontSize } : {}),
                  ...(memo.backgroundColor !== undefined ? { backgroundColor: memo.backgroundColor } : {}),
                })
              }
            } catch (error) {
              abortUpgrade(transaction)
              throw error
            }
          }
        }
      },
      blocking(_current, _next, event) {
        if (event.target instanceof IDBDatabase) event.target.close()
        connection = undefined
      },
      terminated() {
        connection = undefined
      },
    }).catch((error: unknown) => {
      connection = undefined
      throw error
    })
    return connection
  }

  const changes = projectChanges(name)
  const documents = documentStorage(database, changes.publish)

  const list: ListProjects = async () => {
    const db = await database()
    const projects = await db.getAllFromIndex("projects", "updatedAt")
    return projects.map(validateProject).reverse()
  }
  const read: ReadProject = async (id) => {
    const db = await database()
    const project = await db.get("projects", id)
    return project === undefined ? undefined : validateProject(project)
  }
  const rename = async (id: string, title: string) => {
    if (!isValidProjectTitle(title)) throw new Error("Project title cannot be empty")

    const db = await database()
    const tx = db.transaction("projects", "readwrite")
    const changed = await commitWrite(tx, async () => {
      const projectStore = tx.objectStore("projects")
      const record = await projectStore.get(id)
      if (!record) throw new Error("Project no longer exists")

      const project = validateProject(record)
      if (project.title === title) return undefined

      const next = recordProjectEdit({ ...project, title }, Date.now())
      await projectStore.put(next)
      return { projectId: id, revision: next.revision }
    })
    if (changed) changes.publish(changed)
  }
  const create: CreateProject = async () => {
    const now = Date.now()
    const project = {
      id: crypto.randomUUID(),
      title: "제목 없는 프로젝트",
      createdAt: now,
      updatedAt: now,
      revision: 0,
    }
    const db = await database()
    await db.add("projects", project)
    changes.publish({ projectId: project.id, revision: project.revision })
    return project
  }

  async function close() {
    changes.close()
    const db = await connection
    db?.close()
    connection = undefined
  }

  return { list, read, rename, create, close, subscribe: changes.subscribe, ...documents }
}
