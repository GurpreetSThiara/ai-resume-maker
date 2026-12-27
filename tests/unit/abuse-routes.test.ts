import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const getUser = vi.fn()
vi.mock("@/lib/supabase/server", () => ({
  createServerAnonClient: () => ({ auth: { getUser } }),
}))

import { POST as openRouter } from "@/app/api/openrouter/route"
import { POST as trackSheets } from "@/app/api/track-sheets/route"

const signedOut = { data: { user: null }, error: new Error("no session") }
const signedIn = { data: { user: { id: "u1", email: "owner@example.com" } }, error: null }

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://test.local", { method: "POST", headers, body: JSON.stringify(body) })

describe("POST /api/openrouter", () => {
  it("refuses to spend the key while AI is not available", async () => {
    getUser.mockResolvedValue(signedIn)
    const res = await openRouter()
    expect(res.status).toBe(503)
  })
})

describe("POST /api/track-sheets", () => {
  const sent = vi.fn()
  const payload = () => JSON.parse(sent.mock.calls[0][1].body)

  beforeEach(() => {
    sent.mockReset().mockResolvedValue(new Response("{}"))
    getUser.mockReset().mockResolvedValue(signedOut)
    vi.stubGlobal("fetch", sent)
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_APP_SCRIPT_TRACKER_URL", "http://script.local")
    vi.stubEnv("TRACKER_SHARED_SECRET", "s3cret")
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("does not let a signed-out caller ask for an email", async () => {
    await trackSheets(post({ email: "victim@example.com", isLoggedIn: true }))
    expect(payload().isLoggedIn).toBe(false)
  })

  it("mails only the verified account address", async () => {
    getUser.mockResolvedValue(signedIn)
    await trackSheets(post({ email: "victim@example.com" }, { authorization: "Bearer t" }))
    expect(getUser).toHaveBeenCalledWith("t")
    expect(payload()).toMatchObject({ isLoggedIn: true, email: "owner@example.com" })
  })

  it("neutralises formulas and markup, and caps length", async () => {
    await trackSheets(post({ name: '=HYPERLINK("x")', linkedin: "<a href=x>go</a>", template: "a".repeat(900) }))
    expect(payload().name).toBe(`'=HYPERLINK("x")`)
    expect(payload().linkedin).not.toMatch(/[<>]/)
    expect(payload().template.length).toBeLessThanOrEqual(200)
  })

  it("sends the shared secret the script checks", async () => {
    await trackSheets(post({}))
    expect(payload().secret).toBe("s3cret")
  })

  it("rejects a body that is not an object", async () => {
    const res = await trackSheets(post(null))
    expect(res.status).toBe(400)
    expect(sent).not.toHaveBeenCalled()
  })
})
