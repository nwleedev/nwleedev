import type { Project } from "../index"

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
