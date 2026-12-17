import { describe, expect, it } from "vitest"

import {
  clampBorderWidth,
  normalizeBadgeLabelDraft,
  validateBorderWidthInput,
} from "@/features/edit-project/model/border-validation"

describe("validateBorderWidthInput", () => {
  it("accepts integer widths within 1 to 10", () => {
    expect(validateBorderWidthInput("1")).toEqual({ valid: true, clamped: 1 })
    expect(validateBorderWidthInput("5")).toEqual({ valid: true, clamped: 5 })
    expect(validateBorderWidthInput("10")).toEqual({ valid: true, clamped: 10 })
    expect(validateBorderWidthInput("  7  ")).toEqual({ valid: true, clamped: 7 })
  })

  it("rejects out-of-range integers with clamped boundary values", () => {
    const zeroResult = validateBorderWidthInput("0")
    expect(zeroResult.valid).toBe(false)
    expect(zeroResult.clamped).toBe(1)
    expect(zeroResult.message).toBe("1~10px 범위로 입력해 주세요.")

    const highResult = validateBorderWidthInput("15")
    expect(highResult.valid).toBe(false)
    expect(highResult.clamped).toBe(10)
    expect(highResult.message).toBe("1~10px 범위로 입력해 주세요.")
  })

  it("rejects decimal inputs with rounded clamped values", () => {
    const decimalResult = validateBorderWidthInput("2.5")
    expect(decimalResult.valid).toBe(false)
    expect(decimalResult.clamped).toBe(3)
    expect(decimalResult.message).toBe("1~10px 사이의 정수를 입력해 주세요.")
  })

  it("rejects empty and non-numeric inputs without a clamped fallback", () => {
    const emptyResult = validateBorderWidthInput("")
    expect(emptyResult.valid).toBe(false)
    expect(emptyResult.clamped).toBeUndefined()
    expect(emptyResult.message).toBe("1~10px 사이의 숫자를 입력해 주세요.")

    const textResult = validateBorderWidthInput("abc")
    expect(textResult.valid).toBe(false)
    expect(textResult.clamped).toBeUndefined()
    expect(textResult.message).toBe("1~10px 사이의 숫자를 입력해 주세요.")
  })
})

describe("clampBorderWidth", () => {
  it("clamps finite numbers to rounded integers within 1 to 10 and defaults non-finite values to 1", () => {
    expect(clampBorderWidth(0)).toBe(1)
    expect(clampBorderWidth(-4)).toBe(1)
    expect(clampBorderWidth(2.5)).toBe(3)
    expect(clampBorderWidth(15)).toBe(10)
    expect(clampBorderWidth(Number.NaN)).toBe(1)
    expect(clampBorderWidth(Number.POSITIVE_INFINITY)).toBe(1)
  })
})

describe("normalizeBadgeLabelDraft", () => {
  it("returns empty string for whitespace-only drafts and trims non-empty labels", () => {
    expect(normalizeBadgeLabelDraft("")).toBe("")
    expect(normalizeBadgeLabelDraft("   \t\n  ")).toBe("")
    expect(normalizeBadgeLabelDraft("  그룹 A  ")).toBe("그룹 A")
    expect(normalizeBadgeLabelDraft("Hero")).toBe("Hero")
  })
})
