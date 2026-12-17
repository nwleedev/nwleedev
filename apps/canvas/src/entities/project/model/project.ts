import type { Asset, ImageGroup, Memo, MemoUpdate, Placement } from "./records"

export type Project = {
  id: string
  title: string
  createdAt?: number
  updatedAt: number
  revision: number
}

export type ListProjects = () => Promise<readonly Project[]>
export type ReadProject = (id: string) => Promise<Project | undefined>
export type CreateProject = () => Promise<Project>

export type ProjectChange = {
  projectId: string
  revision: number
}

export type ProjectDocument = {
  project: Project
  assets: readonly Asset[]
  placements: readonly Placement[]
  groups?: readonly ImageGroup[]
  memos: readonly Memo[]
  memoUpdates: readonly MemoUpdate[]
}

export function isValidProjectTitle(title: string) {
  return title.trim().length > 0
}

export function validateProject(value: unknown): Project {
  if (
    typeof value !== "object" || value === null ||
    !("id" in value) || typeof value.id !== "string" ||
    !("title" in value) || typeof value.title !== "string" ||
    !("updatedAt" in value) || typeof value.updatedAt !== "number" ||
    !Number.isFinite(new Date(value.updatedAt).getTime()) ||
    !("revision" in value) || typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) || value.revision < 0
  ) {
    throw new Error("Invalid project record")
  }

  const createdAt = "createdAt" in value ? value.createdAt : undefined
  if (
    createdAt !== undefined && (
      typeof createdAt !== "number" ||
      !Number.isFinite(new Date(createdAt).getTime())
    )
  ) {
    throw new Error("Invalid project record")
  }

  return {
    id: value.id,
    title: value.title,
    ...(typeof createdAt === "number" ? { createdAt } : {}),
    updatedAt: value.updatedAt,
    revision: value.revision,
  }
}

export function recordProjectEdit(project: Project, updatedAt: number): Project {
  return { ...project, updatedAt, revision: project.revision + 1 }
}
