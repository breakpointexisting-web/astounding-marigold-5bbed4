import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  return React.useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {}
      const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
      mql.addEventListener("change", onChange)
      function onChange() {
        onStoreChange()
      }
      return () => mql.removeEventListener("change", onChange)
    },
    () => typeof window !== "undefined" && window.innerWidth < MOBILE_BREAKPOINT,
    () => false,
  )
}
