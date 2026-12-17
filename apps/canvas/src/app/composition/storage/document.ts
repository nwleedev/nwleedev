import type { IDBPDatabase } from "idb"

import { validateDocument, validateProject, type MemoUpdate, type ProjectChange, type ProjectDocument } from "@/entities/project"

import { commitWrite, createCommitEdit, stores } from "./commit-edit"
import { groupStorage } from "./group-storage"
import { memoStorage } from "./memo-storage"
import { deletePlacementRecords, keyPrefix } from "./placement-records"
import { placementStorage } from "./placement-storage"
import type { Schema } from "./schema"

export function documentStorage(
  database: () => Promise<IDBPDatabase<Schema>>,
  publish: (change: ProjectChange) => void,
) {
  const commitEdit = createCommitEdit(database, publish)
  return {
    ...placementStorage(commitEdit),
    ...groupStorage(commitEdit),
    ...memoStorage(commitEdit),

    async deleteDocument(id: string) {
      const db = await database()
      const tx = db.transaction(stores, "readwrite")
      return commitWrite(tx, async () => {
        const projects = tx.objectStore("projects")
        if (await projects.getKey(id) === undefined) return false

        const range = keyPrefix(id)
        const groupsStore = tx.objectStore("groups")
        const memosStore = tx.objectStore("memos")
        const memoUpdatesStore = tx.objectStore("memoUpdates")
        const placementsStore = tx.objectStore("placements")

        const [groupIds, memoIds, placementIds] = await Promise.all([
          groupsStore.index("projectOrder").getAllKeys(range),
          memosStore.index("projectOrder").getAllKeys(range),
          placementsStore.index("projectOrder").getAllKeys(range),
        ])
        for (const groupId of groupIds) await groupsStore.delete(groupId)
        for (const memoId of memoIds) {
          await memoUpdatesStore.delete(keyPrefix(memoId))
          await memosStore.delete(memoId)
        }
        for (const placementId of placementIds) await deletePlacementRecords(tx, placementId)
        await tx.objectStore("assets").delete(range)
        await projects.delete(id)
        return true
      })
    },

    async addDocument(document: Omit<ProjectDocument, "memoUpdates"> & { memoUpdates?: readonly MemoUpdate[] }) {
      const { assets, placements, memos } = document
      const groups = document.groups ?? []
      const memoUpdates = document.memoUpdates ?? []
      const db = await database()
      const savedAt = Date.now()
      const project = validateProject({ ...document.project, createdAt: savedAt, updatedAt: savedAt })
      validateDocument({ ...document, project, groups, memoUpdates })
      const tx = db.transaction(stores, "readwrite")

      await commitWrite(tx, async () => {
        await tx.objectStore("projects").add(project)
        for (const asset of assets) await tx.objectStore("assets").add(asset)
        for (const group of groups) await tx.objectStore("groups").add(group)
        for (const placement of placements) await tx.objectStore("placements").add(placement)
        for (const memo of memos) await tx.objectStore("memos").add(memo)
        for (const update of memoUpdates) await tx.objectStore("memoUpdates").add(update)
      })
      publish({ projectId: project.id, revision: project.revision })
    },

    async readDocument(id: string): Promise<ProjectDocument | undefined> {
      const db = await database()
      const tx = db.transaction(stores)
      const completion = tx.done
      void completion.catch(() => undefined)
      const range = keyPrefix(id)
      const project = await tx.objectStore("projects").get(id)

      if (!project) {
        await completion
        return undefined
      }

      const [assets, placements, groups, memos] = await Promise.all([
        tx.objectStore("assets").getAll(range),
        tx.objectStore("placements").index("projectOrder").getAll(range),
        tx.objectStore("groups").index("projectOrder").getAll(range),
        tx.objectStore("memos").index("projectOrder").getAll(range),
      ])
      const updates = tx.objectStore("memoUpdates")
      const changes = await Promise.all(memos.map(({ id: memoId }) => updates.getAll(keyPrefix(memoId))))
      const memoUpdates = changes.flat()
      await completion
      const document = { project: validateProject(project), assets, placements, groups, memos, memoUpdates }
      validateDocument(document)
      return document
    },
  }
}
