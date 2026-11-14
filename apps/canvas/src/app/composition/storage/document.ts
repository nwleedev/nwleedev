import type { IDBPDatabase } from "idb"

import { validateDocument, type MemoUpdate, type Project, type ProjectChange, type ProjectDocument } from "@/entities/project"

import { commitWrite, createCommitEdit, stores } from "./commit-edit"
import { memoStorage } from "./memo-storage"
import { deletePlacementRecords, keyPrefix } from "./placement-records"
import { placementStorage } from "./placement-storage"
import type { Schema } from "./schema"

export function documentStorage(
  database: () => Promise<IDBPDatabase<Schema>>,
  validateProject: (value: unknown) => Project,
  publish: (change: ProjectChange) => void,
) {
  const commitEdit = createCommitEdit(database, validateProject, publish)
  return {
    ...placementStorage(commitEdit),
    ...memoStorage(commitEdit),

    async deleteDocument(id: string) {
      const db = await database()
      const tx = db.transaction(stores, "readwrite")
      return commitWrite(tx, async () => {
        const projects = tx.objectStore("projects")
        if (await projects.getKey(id) === undefined) return false

        const range = keyPrefix(id)
        const placements = await tx.objectStore("placements").index("projectOrder").getAllKeys(range)
        for (const placementId of placements) await deletePlacementRecords(tx, placementId)
        await tx.objectStore("assets").delete(range)
        await projects.delete(id)
        return true
      })
    },

    async addDocument(document: Omit<ProjectDocument, "memoUpdates"> & { memoUpdates?: readonly MemoUpdate[] }) {
      const { project, assets, placements, memos } = document
      const memoUpdates = document.memoUpdates ?? []
      validateProject(project)
      validateDocument({ ...document, memoUpdates })
      const db = await database()
      const tx = db.transaction(stores, "readwrite")

      await commitWrite(tx, async () => {
        await tx.objectStore("projects").add(project)
        for (const asset of assets) await tx.objectStore("assets").add(asset)
        for (const placement of placements) await tx.objectStore("placements").add(placement)
        for (const memo of memos) await tx.objectStore("memos").add(memo)
        for (const update of memoUpdates) await tx.objectStore("memoUpdates").add(update)
      })
      publish({ projectId: project.id, revision: project.revision })
    },

    async readDocument(id: string): Promise<ProjectDocument | undefined> {
      const db = await database()
      const tx = db.transaction(stores)
      const range = keyPrefix(id)
      const project = await tx.objectStore("projects").get(id)

      if (!project) {
        await tx.done
        return undefined
      }

      const [assets, placements] = await Promise.all([
        tx.objectStore("assets").getAll(range),
        tx.objectStore("placements").index("projectOrder").getAll(range),
      ])
      const records = await Promise.all(
        placements.map(({ id: placementId }) => tx.objectStore("memos").index("placement").get(placementId)),
      )
      const memos = records.filter((memo) => memo !== undefined)
      const updates = tx.objectStore("memoUpdates")
      const changes = await Promise.all(memos.map(({ id: memoId }) => updates.getAll(keyPrefix(memoId))))
      const memoUpdates = changes.flat()
      await tx.done
      const document = { project: validateProject(project), assets, placements, memos, memoUpdates }
      validateDocument(document)
      return document
    },
  }
}
