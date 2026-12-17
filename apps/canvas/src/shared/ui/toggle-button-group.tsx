import type { ReactNode } from "react"
import { ToggleButton as AriaToggleButton } from "react-aria-components/ToggleButton"
import { ToggleButtonGroup as AriaToggleButtonGroup, type Key } from "react-aria-components/ToggleButtonGroup"

import "./toggle-button-group.css"

export type ToggleButtonGroupProps = {
  "aria-label": string
  selectionMode?: "single" | "multiple"
  disallowEmptySelection?: boolean
  selectedKeys?: Iterable<string>
  defaultSelectedKeys?: Iterable<string>
  onSelectionChange?: (keys: Set<string>) => void
  isDisabled?: boolean
  density?: "compact" | "regular"
  children: ReactNode
}

export type ToggleButtonItemProps = {
  id: string
  "aria-label"?: string
  isDisabled?: boolean
  children: ReactNode
}

export function ToggleButtonGroup({
  "aria-label": ariaLabel,
  selectionMode = "single",
  disallowEmptySelection,
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  isDisabled,
  density = "regular",
  children,
}: ToggleButtonGroupProps) {
  function handleSelectionChange(keys: Set<Key>) {
    onSelectionChange?.(new Set(Array.from(keys, String)))
  }

  return (
    <AriaToggleButtonGroup
      className="studio-toggle-group"
      data-density={density}
      aria-label={ariaLabel}
      selectionMode={selectionMode}
      disallowEmptySelection={disallowEmptySelection}
      selectedKeys={selectedKeys}
      defaultSelectedKeys={defaultSelectedKeys}
      onSelectionChange={onSelectionChange ? handleSelectionChange : undefined}
      isDisabled={isDisabled}
    >
      {children}
    </AriaToggleButtonGroup>
  )
}

export function ToggleButtonItem({
  id,
  "aria-label": ariaLabel,
  isDisabled,
  children,
}: ToggleButtonItemProps) {
  return (
    <AriaToggleButton
      className="studio-toggle-item"
      id={id}
      aria-label={ariaLabel}
      isDisabled={isDisabled}
    >
      {children}
    </AriaToggleButton>
  )
}
