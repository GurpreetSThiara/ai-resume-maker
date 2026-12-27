import type { Metadata } from "next"
import { DELETE_ACCOUNT, SUPPORT_EMAIL } from "@/config/urls"
import { pageSocialMetadata } from "@/lib/seo"

const TITLE = "Delete your account | CreateFreeCV.com"
const DESCRIPTION = "How to delete your CreateFreeCV account and the data stored with it."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `https://createfreecv.com${DELETE_ACCOUNT}` },
  ...pageSocialMetadata({ title: TITLE, description: DESCRIPTION, path: DELETE_ACCOUNT }),
}

export default function DeleteAccountPage() {
  return (
    <div className="container mx-auto max-w-2xl space-y-4 px-4 py-12">
      <h1 className="text-3xl font-bold">Delete your CreateFreeCV account</h1>
      <p>You can delete your account yourself, or ask us to do it.</p>

      <h2 className="pt-4 text-xl font-semibold">In the Android app</h2>
      <p>Sign in, open the menu and choose Delete account.</p>

      <h2 className="pt-4 text-xl font-semibold">On the website</h2>
      <p>Sign in, open Settings and choose Delete Account.</p>

      <h2 className="pt-4 text-xl font-semibold">By email</h2>
      <p>
        Write to <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the email address on
        your account and ask for it to be deleted.
      </p>

      <h2 className="pt-4 text-xl font-semibold">What is deleted</h2>
      <p>Your account, profile, cloud-saved resumes and portfolios are permanently removed.</p>
      <p>Resumes saved only on your device stay there until you delete them or uninstall the app.</p>
    </div>
  )
}
