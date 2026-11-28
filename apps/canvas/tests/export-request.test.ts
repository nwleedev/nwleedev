import assert from "node:assert/strict"
import { test } from "node:test"

import { exportRequestFormat } from "../src/features/export-image/model/export-quality.ts"

test("JPG 품질 0과 100을 인코더 범위의 양 끝으로 변환한다", () => {
  assert.deepEqual(exportRequestFormat("jpg", 0), { format: "jpg", quality: 0 })
  assert.deepEqual(exportRequestFormat("jpg", 100), { format: "jpg", quality: 1 })
})

test("PNG와 SVG 요청은 이전 JPG 품질과 관계없이 기본 품질을 사용한다", () => {
  for (const format of ["png", "svg"] as const) {
    assert.deepEqual(exportRequestFormat(format, 37), { format, quality: 1 })
  }
})
