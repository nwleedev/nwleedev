export function readMemoTypography(theme: CSSStyleDeclaration) {
  return {
    fontFamily: theme.getPropertyValue("--memo-font-family").trim(),
    lineHeightRatio: Number(theme.getPropertyValue("--memo-line-height")),
  }
}
