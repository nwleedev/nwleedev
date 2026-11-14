import type { IDBPDatabase, IDBPTransaction } from "idb"

import type { Project, ProjectChange } from "@/entities/project"

import type { Schema } from "./schema"

export const stores = ["projects", "assets", "placements", "memos", "memoUpdates"] as const

export type WriteTransaction = IDBPTransaction<Schema, typeof stores, "readwrite">

export async function commitWrite<Result>(
  tx: WriteTransaction,
  operation: () => Promise<Result>,
): Promise<Result> {
  const completion = tx.done
  // Observe rejection while individual requests are still pending.
  void completion.catch(() => undefined)
  try {
    const result = await operation()
    await completion
    return result
  } catch (error) {
    try {
      tx.abort()
    } catch (abortError) {
      if (!(abortError instanceof DOMException && abortError.name === "InvalidStateError")) {
        throw abortError
      }
    }
    await completion.catch(() => undefined)
    throw error
  }
}

export function createCommitEdit(
  database: () => Promise<IDBPDatabase<Schema>>,
  validateProject: (value: unknown) => Project,
  publish: (change: ProjectChange) => void,
) {
  return async function commitEdit(
    projectId: string,
    edit: (tx: WriteTransaction) => Promise<boolean>,
    missingProject: "reject" | "skip" = "reject",
  ) {
    const db = await database()
    const tx = db.transaction(stores, "readwrite")
    const committed = await commitWrite(tx, async () => {
      const projects = tx.objectStore("projects")
      const record = await projects.get(projectId)
      if (!record) {
        if (missingProject === "skip") return undefined
        throw new Error("Project no longer exists")
      }
      const project = validateProject(record)
      if (!await edit(tx)) return undefined

      const next = { ...project, updatedAt: Date.now(), revision: project.revision + 1 }
      await projects.put(next)
      return next
    })
    if (committed) publish({ projectId, revision: committed.revision })
    return committed !== undefined
  }
}
