import type { Metadata } from "next"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"

export const metadata: Metadata = {
  title: "Reset password | CreateFreeCV.com",
  robots: { index: false, follow: false },
}

export default function ResetPasswordPage() {
  return (
    <div className="container mx-auto max-w-md px-4 py-16">
      <ResetPasswordForm />
    </div>
  )
}
