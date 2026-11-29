import { openDB, type IDBPDatabase } from "idb"

import { isValidProjectTitle, recordProjectEdit, validateProject, type CreateProject, type ListProjects, type ReadProject } from "@/entities/project"

import { projectChanges } from "./changes"
import { commitWrite } from "./commit-edit"
import { documentStorage } from "./document"
import type { Schema } from "./schema"

const databaseVersion = 4
const documentStoresVersion = 2
const timestampVersion = 3
const memoUpdatesVersion = 4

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
          db.createObjectStore("memos", { keyPath: "id" }).createIndex("placement", "placementId", { unique: true })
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
          } catch {
            try {
              transaction.abort()
            } catch (error) {
              if (!(error instanceof DOMException && error.name === "InvalidStateError")) throw error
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
