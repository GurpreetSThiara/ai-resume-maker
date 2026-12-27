"use client"

import { useState, type FormEvent } from "react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MESSAGES } from "@/constants/messages"
import { useAuth } from "@/contexts/auth-context"
import { supabase } from "@/lib/supabase/client"

/**
 * Choose a new password. The link in the reset email signs the user in, so a
 * session is what shows the link was valid.
 */
export function ResetPasswordForm() {
  const { user, loading } = useAuth()
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isDone, setIsDone] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (password.length < 6) return setError(MESSAGES.PASSWORD_TOO_SHORT)
    if (password !== confirmation) return setError(MESSAGES.PASSWORD_MISMATCH)

    setIsSaving(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setIsSaving(false)

    if (error) setError(`${MESSAGES.PASSWORD_UPDATE_FAILED} ${error.message}`)
    else setIsDone(true)
  }

  if (loading) return null

  if (isDone || !user) {
    return (
      <Alert>
        <AlertDescription>{isDone ? MESSAGES.PASSWORD_UPDATED : MESSAGES.RESET_LINK_INVALID}</AlertDescription>
      </Alert>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h1 className="text-2xl font-bold">Choose a new password</h1>
      <div className="space-y-2">
        <Label htmlFor="new-password">New password</Label>
        <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
      </div>
      {error && (
        <Alert className="border-destructive/30 bg-destructive/10">
          <AlertDescription className="text-destructive">{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" className="w-full" disabled={isSaving}>
        {isSaving ? "Saving..." : "Change password"}
      </Button>
    </form>
  )
}
