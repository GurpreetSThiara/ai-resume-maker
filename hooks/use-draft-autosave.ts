import { useCallback, useEffect, useRef } from "react"
import { DRAFT_AUTOSAVE_DELAY_MS } from "@/config/resumeConfig"

/**
 * Runs `save` shortly after it last changed, and immediately if the page is
 * hidden, closed or navigated away from while a save is still waiting.
 *
 * Memoise `save` on the data it writes. Pass `null` while there is nothing worth
 * saving, so placeholder content cannot overwrite a stored draft.
 */
export function useDraftAutosave(save: (() => void) | null) {
  const pending = useRef<(() => void) | null>(null)

  const flush = useCallback(() => {
    pending.current?.()
    pending.current = null
  }, [])

  useEffect(() => {
    pending.current = save
    if (!save) return
    const timer = window.setTimeout(flush, DRAFT_AUTOSAVE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [save, flush])

  useEffect(() => {
    // `pagehide` covers reload and close; `visibilitychange` covers mobile
    // browsers that discard a background tab without firing it.
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", flush)
      flush()
    }
  }, [flush])
}
