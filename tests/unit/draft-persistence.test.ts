import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LS_KEYS, getValidResumeFromLocalStorage } from "@/utils/localstorage"
import { getSectionsWithCustomFields } from "@/utils/sectionOrdering"
import { validateResumeData } from "@/utils/validateResume"
import { sampleResume } from "@/lib/examples/resume-example"

/** A resume as the builder holds it after the user reorders sections. */
const reordered = () => ({
  ...sampleResume,
  sections: getSectionsWithCustomFields(sampleResume.sections, sampleResume.custom).reverse(),
})

describe("saved drafts", () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it("accepts a resume whose sections were reordered", () => {
    expect(reordered().sections.some((s) => s.id === "custom-fields")).toBe(true)
    expect(validateResumeData(reordered())).toEqual({ ok: true })
  })

  it("keeps a copy of a draft it cannot load", () => {
    const raw = JSON.stringify({ basics: "broken" })
    store.set(LS_KEYS.resumeData, raw)

    expect(getValidResumeFromLocalStorage()).toBeNull()
    expect(store.get(LS_KEYS.resumeDataBackup)).toBe(raw)
  })
})
