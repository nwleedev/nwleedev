import { describe, expect, it } from "vitest"

import { tokenizeMarkdown, type MarkdownLine } from "@/features/edit-project"

function reconstruct(lines: readonly MarkdownLine[]): string {
  return lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n")
}

describe("tokenizeMarkdown", () => {
  it("preserves raw source text verbatim across mixed markdown syntax", () => {
    const samples = [
      "",
      "\n\n",
      "# 제목\n## 소제목\n본문 **강조**와 `code` 그리고 \\**escaped\\**",
      "> 인용문 **굵게**\n- 항목 1\n* 항목 2\n+ 항목 3\n12. 번호 항목",
      "  - 들여쓰기 목록 `a` **b**",
      "``**not bold** `tick` ``",
      "`unclosed backtick and **unclosed bold",
      "####### not heading\n#nospace\n****\n\\",
    ]

    for (const source of samples) {
      const lines = tokenizeMarkdown(source)
      expect(reconstruct(lines)).toBe(source)
    }
  })

  it("tokenizes ATX headings with marker token and heading line kind", () => {
    const lines = tokenizeMarkdown("# 제목\n## 소제목\n###### 레벨6\n####### 일반\n#공백없음")

    expect(lines[0]).toEqual({
      kind: "heading",
      tokens: [
        { kind: "marker", text: "# " },
        { kind: "text", text: "제목" },
      ],
    })
    expect(lines[1]).toEqual({
      kind: "heading",
      tokens: [
        { kind: "marker", text: "## " },
        { kind: "text", text: "소제목" },
      ],
    })
    expect(lines[2]).toEqual({
      kind: "heading",
      tokens: [
        { kind: "marker", text: "###### " },
        { kind: "text", text: "레벨6" },
      ],
    })
    expect(lines[3].kind).toBe("paragraph")
    expect(lines[4].kind).toBe("paragraph")
  })

  it("tokenizes blockquote and list prefixes with marker tokens", () => {
    const lines = tokenizeMarkdown("> 인용\n- 첫째\n* 둘째\n+ 셋째\n1. 번호")

    expect(lines[0]).toEqual({
      kind: "quote",
      tokens: [
        { kind: "marker", text: "> " },
        { kind: "text", text: "인용" },
      ],
    })
    expect(lines[1]).toEqual({
      kind: "list",
      tokens: [
        { kind: "marker", text: "- " },
        { kind: "text", text: "첫째" },
      ],
    })
    expect(lines[2]).toEqual({
      kind: "list",
      tokens: [
        { kind: "marker", text: "* " },
        { kind: "text", text: "둘째" },
      ],
    })
    expect(lines[3]).toEqual({
      kind: "list",
      tokens: [
        { kind: "marker", text: "+ " },
        { kind: "text", text: "셋째" },
      ],
    })
    expect(lines[4]).toEqual({
      kind: "list",
      tokens: [
        { kind: "marker", text: "1. " },
        { kind: "text", text: "번호" },
      ],
    })
  })

  it("matches strong emphasis adjacent to Korean particles and includes closing asterisks", () => {
    const [line] = tokenizeMarkdown("**강조**와")

    expect(line).toEqual({
      kind: "paragraph",
      tokens: [
        { kind: "strong", text: "**강조**" },
        { kind: "text", text: "와" },
      ],
    })
  })

  it("includes enclosing backticks in single-backtick and multi-backtick code tokens while ignoring inner bold", () => {
    const [singleLine] = tokenizeMarkdown("`code`")
    expect(singleLine).toEqual({
      kind: "paragraph",
      tokens: [{ kind: "code", text: "`code`" }],
    })

    const multiSource = "``**not bold** `tick` ``"
    const [multiLine] = tokenizeMarkdown(multiSource)
    expect(multiLine).toEqual({
      kind: "paragraph",
      tokens: [{ kind: "code", text: multiSource }],
    })
  })

  it("prevents backslash-escaped asterisks from creating strong tokens", () => {
    const source = "\\**not bold\\**"
    const [line] = tokenizeMarkdown(source)

    expect(reconstruct([line])).toBe(source)
    expect(line.tokens.some((token) => token.kind === "strong")).toBe(false)
    expect(line.tokens.filter((token) => token.kind === "escape")).toEqual([
      { kind: "escape", text: "\\*" },
      { kind: "escape", text: "\\*" },
    ])
  })

  it("handles 5,000-character unterminated asterisks in linear time under 50ms", () => {
    const source = "**a ".repeat(1250)
    const startedAt = performance.now()
    const lines = tokenizeMarkdown(source)
    const elapsedMs = performance.now() - startedAt

    expect(elapsedMs).toBeLessThan(50)
    expect(reconstruct(lines)).toBe(source)
    expect(lines[0].tokens.some((token) => token.kind === "strong")).toBe(false)
  })

  it("tokenizes unclosed 5,000-character asterisk and backtick inputs within 50ms without character loss", () => {
    const inputs = [
      "**".repeat(2500),
      "`".repeat(5000),
    ]

    for (const source of inputs) {
      const startedAt = performance.now()
      const lines = tokenizeMarkdown(source)
      const elapsedMs = performance.now() - startedAt

      expect(elapsedMs).toBeLessThan(50)
      expect(reconstruct(lines)).toBe(source)
      expect(lines[0].tokens.some((token) => (token.kind === "strong") || (token.kind === "code"))).toBe(false)
    }
  })
})
