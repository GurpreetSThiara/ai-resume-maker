import { supabase } from "@/lib/supabase/client"

/**
 * Permanently delete the signed-in user's account and cloud data. Runs in the
 * `dynamic-responder` Edge Function, because removing an auth user needs the
 * service-role key.
 */
export async function deleteAccount(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("dynamic-responder")
  if (error) throw error
  if (!data?.success) throw new Error(data?.error)

  // The user no longer exists, so only the local session needs clearing.
  await supabase.auth.signOut({ scope: "local" })
}
