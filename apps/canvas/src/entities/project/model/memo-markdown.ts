export type MarkdownTokenKind = "text" | "marker" | "strong" | "code" | "escape"

export type MarkdownToken = {
  kind: MarkdownTokenKind
  text: string
}

export type MarkdownLineKind = "paragraph" | "heading" | "quote" | "list"

export type MarkdownLine = {
  kind: MarkdownLineKind
  tokens: readonly MarkdownToken[]
}

type BlockPrefix = {
  kind: MarkdownLineKind
  indent: number
  markerEnd: number
}

type RawAtom =
  | { kind: "text"; text: string }
  | { kind: "escape"; text: string }
  | { kind: "code"; text: string }
  | { kind: "delim"; text: string; canOpen: boolean; canClose: boolean }

const spaceCode = 32
const hashCode = 35
const asteriskCode = 42
const plusCode = 43
const hyphenCode = 45
const periodCode = 46
const zeroCode = 48
const nineCode = 57
const greaterThanCode = 62
const backslashCode = 92
const backtickCode = 96
const maximumHeadingLevel = 6
const maximumOrderedDigits = 9
const whitespacePattern = /\s/

function isAsciiDigit(code: number): boolean {
  return (code >= zeroCode) && (code <= nineCode)
}

function isAsciiPunctuation(code: number): boolean {
  if ((code >= 33) && (code <= 47)) return true
  if ((code >= 58) && (code <= 64)) return true
  if ((code >= 91) && (code <= 96)) return true
  return (code >= 123) && (code <= 126)
}

function isWhitespaceChar(char: string): boolean {
  return whitespacePattern.test(char)
}

function isBulletCode(code: number): boolean {
  if (code === hyphenCode) return true
  return (code === asteriskCode) || (code === plusCode)
}

function matchBlockPrefix(line: string): BlockPrefix {
  let hashes = 0
  while ((hashes < line.length) && (hashes <= maximumHeadingLevel)) {
    if (line.charCodeAt(hashes) !== hashCode) break
    hashes += 1
  }
  const validHeadingCount = (hashes >= 1) && (hashes <= maximumHeadingLevel)
  if (validHeadingCount && (line.charCodeAt(hashes) === spaceCode)) {
    return { kind: "heading", indent: 0, markerEnd: hashes + 1 }
  }

  const startsQuote = (line.charCodeAt(0) === greaterThanCode) && (line.charCodeAt(1) === spaceCode)
  if (startsQuote) {
    return { kind: "quote", indent: 0, markerEnd: 2 }
  }

  let indent = 0
  while ((indent < line.length) && (line.charCodeAt(indent) === spaceCode)) {
    indent += 1
  }
  if (indent < line.length) {
    const first = line.charCodeAt(indent)
    if (isBulletCode(first) && (line.charCodeAt(indent + 1) === spaceCode)) {
      return { kind: "list", indent, markerEnd: indent + 2 }
    }

    let digitEnd = indent
    while ((digitEnd < line.length) && isAsciiDigit(line.charCodeAt(digitEnd))) {
      digitEnd += 1
    }
    const digitCount = digitEnd - indent
    const validDigits = (digitCount >= 1) && (digitCount <= maximumOrderedDigits)
    const hasOrderedSuffix = (line.charCodeAt(digitEnd) === periodCode) && (line.charCodeAt(digitEnd + 1) === spaceCode)
    if (validDigits && hasOrderedSuffix) {
      return { kind: "list", indent, markerEnd: digitEnd + 2 }
    }
  }

  return { kind: "paragraph", indent: 0, markerEnd: 0 }
}

function indexBacktickRuns(slice: string): Map<number, number[]> {
  const runsByLength = new Map<number, number[]>()
  let index = 0
  while (index < slice.length) {
    if (slice.charCodeAt(index) !== backtickCode) {
      index += 1
      continue
    }
    const start = index
    while ((index < slice.length) && (slice.charCodeAt(index) === backtickCode)) {
      index += 1
    }
    const length = index - start
    const existing = runsByLength.get(length)
    if (existing) {
      existing.push(start)
    } else {
      runsByLength.set(length, [start])
    }
  }
  return runsByLength
}

function findClosingBacktickRun(
  runsByLength: Map<number, number[]>,
  cursors: Map<number, number>,
  length: number,
  minimumStart: number,
): number {
  const runs = runsByLength.get(length)
  if (!runs) return -1
  let cursor = cursors.get(length) ?? 0
  while ((cursor < runs.length) && (runs[cursor] < minimumStart)) {
    cursor += 1
  }
  cursors.set(length, cursor)
  if (cursor >= runs.length) return -1
  return runs[cursor]
}

function pushTextAtom(atoms: RawAtom[], text: string): void {
  if (text.length === 0) return
  const last = atoms[atoms.length - 1]
  if (last && (last.kind === "text")) {
    last.text += text
    return
  }
  atoms.push({ kind: "text", text })
}

function scanInlineAtoms(slice: string): RawAtom[] {
  const atoms: RawAtom[] = []
  const runsByLength = indexBacktickRuns(slice)
  const cursors = new Map<number, number>()
  let textStart = 0
  let index = 0

  while (index < slice.length) {
    const code = slice.charCodeAt(index)

    if ((code === backslashCode) && ((index + 1) < slice.length)) {
      const nextCode = slice.charCodeAt(index + 1)
      if (isAsciiPunctuation(nextCode)) {
        pushTextAtom(atoms, slice.slice(textStart, index))
        atoms.push({ kind: "escape", text: slice.slice(index, index + 2) })
        index += 2
        textStart = index
        continue
      }
    }

    if (code === backtickCode) {
      const runStart = index
      while ((index < slice.length) && (slice.charCodeAt(index) === backtickCode)) {
        index += 1
      }
      const runLength = index - runStart
      const closingStart = findClosingBacktickRun(runsByLength, cursors, runLength, index)
      if (closingStart !== -1) {
        pushTextAtom(atoms, slice.slice(textStart, runStart))
        const codeEnd = closingStart + runLength
        atoms.push({ kind: "code", text: slice.slice(runStart, codeEnd) })
        index = codeEnd
        textStart = index
      }
      continue
    }

    if (code === asteriskCode) {
      const runStart = index
      while ((index < slice.length) && (slice.charCodeAt(index) === asteriskCode)) {
        index += 1
      }
      const runLength = index - runStart
      if (runLength < 2) continue

      const canOpen = (index < slice.length) && !isWhitespaceChar(slice[index])
      const canClose = (runStart > 0) && !isWhitespaceChar(slice[runStart - 1])
      if (!canOpen && !canClose) continue

      pushTextAtom(atoms, slice.slice(textStart, runStart))
      const pairCount = Math.floor(runLength / 2)
      const hasOdd = (runLength % 2) === 1
      const opensOnly = canOpen && !canClose
      const leadOdd = hasOdd && opensOnly
      if (leadOdd) {
        pushTextAtom(atoms, "*")
      }
      for (let pair = 0; pair < pairCount; pair += 1) {
        atoms.push({ kind: "delim", text: "**", canOpen, canClose })
      }
      if (hasOdd && !leadOdd) {
        pushTextAtom(atoms, "*")
      }
      textStart = index
      continue
    }

    index += 1
  }

  pushTextAtom(atoms, slice.slice(textStart))
  return atoms
}

function matchStrongDelimiters(atoms: readonly RawAtom[]): Int32Array {
  const pairOf = new Int32Array(atoms.length)
  pairOf.fill(-1)
  const openStack: number[] = []

  for (let index = 0; index < atoms.length; index += 1) {
    const atom = atoms[index]
    if (atom.kind !== "delim") continue

    const canMatchTop = atom.canClose && (openStack.length > 0)
    if (canMatchTop) {
      const openIndex = openStack[openStack.length - 1]
      if (index > (openIndex + 1)) {
        openStack.pop()
        pairOf[openIndex] = index
        continue
      }
    }

    if (atom.canOpen) {
      openStack.push(index)
    }
  }

  return pairOf
}

function pushToken(tokens: MarkdownToken[], kind: MarkdownTokenKind, text: string): void {
  if (text.length === 0) return
  const last = tokens[tokens.length - 1]
  const lastIsText = (last !== undefined) && (last.kind === "text")
  if ((kind === "text") && lastIsText) {
    last.text += text
    return
  }
  tokens.push({ kind, text })
}

function emitStrongSpan(
  tokens: MarkdownToken[],
  atoms: readonly RawAtom[],
  startIndex: number,
  endIndex: number,
): void {
  let buffer = ""
  for (let index = startIndex; index <= endIndex; index += 1) {
    const atom = atoms[index]
    if (atom.kind === "code") {
      pushToken(tokens, "strong", buffer)
      buffer = ""
      pushToken(tokens, "code", atom.text)
    } else {
      buffer += atom.text
    }
  }
  pushToken(tokens, "strong", buffer)
}

function emitInlineTokens(tokens: MarkdownToken[], slice: string): void {
  if (slice.length === 0) return
  const atoms = scanInlineAtoms(slice)
  const pairOf = matchStrongDelimiters(atoms)

  let index = 0
  while (index < atoms.length) {
    const closeIndex = pairOf[index]
    if (closeIndex !== -1) {
      emitStrongSpan(tokens, atoms, index, closeIndex)
      index = closeIndex + 1
      continue
    }

    const atom = atoms[index]
    if (atom.kind === "delim") {
      pushToken(tokens, "text", atom.text)
    } else {
      pushToken(tokens, atom.kind, atom.text)
    }
    index += 1
  }
}

export function tokenizeMarkdown(source: string): MarkdownLine[] {
  const rawLines = source.split("\n")
  return rawLines.map((line) => {
    const prefix = matchBlockPrefix(line)
    const tokens: MarkdownToken[] = []

    if (prefix.indent > 0) {
      tokens.push({ kind: "text", text: line.slice(0, prefix.indent) })
    }
    if (prefix.markerEnd > prefix.indent) {
      tokens.push({ kind: "marker", text: line.slice(prefix.indent, prefix.markerEnd) })
    }

    emitInlineTokens(tokens, line.slice(prefix.markerEnd))
    return { kind: prefix.kind, tokens }
  })
}
