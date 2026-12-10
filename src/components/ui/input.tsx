"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { fieldSurface } from "./appearance"
import { DateSuggestionText } from "./date-suggestion"

const inputClasses = "flex h-(--control-h) w-full px-3 py-1.5 placeholder:text-[var(--ds-field-placeholder)] placeholder:opacity-100 disabled:pointer-events-none"

type InputProps = React.ComponentProps<"input">

/** Keep an empty date empty: today is only suggested until the user chooses it. */
function DateInput({ className, onChange, onKeyDown, onBlur, value, defaultValue, ...props }: InputProps) {
  const [hasUncontrolledValue, setHasUncontrolledValue] = React.useState(Boolean(defaultValue))
  const empty = value !== undefined ? !value : !hasUncontrolledValue
  const [editing, setEditing] = React.useState(false)
  // A partial date entry has an empty value but must stay visible after blur:
  // the native control reports it through validity.badInput.
  const [hasPartialInput, setHasPartialInput] = React.useState(false)
  const showSuggestion = empty && !hasPartialInput
  const suggestionId = React.useId()
  const describedBy = [props["aria-describedby"], showSuggestion && !props.disabled ? suggestionId : null].filter(Boolean).join(" ") || undefined

  return (
    <span className="date-suggestion-field">
      <input
        data-slot="input"
        data-date-empty={showSuggestion || undefined}
        data-date-editing={editing || undefined}
        className={cn(fieldSurface, inputClasses, className)}
        {...props}
        value={value}
        defaultValue={defaultValue}
        aria-describedby={describedBy}
        onKeyDown={event => {
          if (event.key !== "Tab" && event.key !== "Shift") setEditing(true)
          onKeyDown?.(event)
        }}
        onBlur={event => { setHasPartialInput(event.currentTarget.validity.badInput); setEditing(false); onBlur?.(event) }}
        onChange={event => {
          setHasPartialInput(event.currentTarget.validity.badInput)
          if (value === undefined) setHasUncontrolledValue(Boolean(event.currentTarget.value))
          onChange?.(event)
        }}
      />
      {showSuggestion && <span id={suggestionId} className="date-suggestion-label">
        {props.disabled ? "—" : <DateSuggestionText />}
      </span>}
    </span>
  )
}

/** Common field surface; dates keep their original values and validation. */
function Input({ className, type, ...props }: InputProps) {
  if (type === "date" || type === "datetime-local") {
    return <DateInput type={type} className={className} {...props} />
  }
  return <input type={type} data-slot="input" className={cn(fieldSurface, inputClasses, className)} {...props} />
}

export { Input }
