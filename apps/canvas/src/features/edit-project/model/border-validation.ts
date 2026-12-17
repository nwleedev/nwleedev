import { maximumBorderWidth, minimumBorderWidth, normalizeLabel } from "@/entities/project"

export type BorderWidthValidation = {
  valid: boolean
  clamped?: number
  message?: string
}

export function clampBorderWidth(value: number): number {
  if (!Number.isFinite(value)) return minimumBorderWidth
  return Math.min(maximumBorderWidth, Math.max(minimumBorderWidth, Math.round(value)))
}

export function validateBorderWidthInput(raw: string): BorderWidthValidation {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return { valid: false, message: "1~10px 사이의 숫자를 입력해 주세요." }
  }

  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) {
    return { valid: false, message: "1~10px 사이의 숫자를 입력해 주세요." }
  }

  if (!Number.isInteger(parsed)) {
    return {
      valid: false,
      clamped: clampBorderWidth(parsed),
      message: "1~10px 사이의 정수를 입력해 주세요.",
    }
  }

  if ((parsed < minimumBorderWidth) || (parsed > maximumBorderWidth)) {
    return {
      valid: false,
      clamped: clampBorderWidth(parsed),
      message: "1~10px 범위로 입력해 주세요.",
    }
  }

  return { valid: true, clamped: parsed }
}

export function normalizeBadgeLabelDraft(raw: string): string {
  return normalizeLabel(raw) ?? ""
}
