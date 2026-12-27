import { TRACKER_FIELD_MAX_LENGTH } from "@/config/trackingConfig"

/** A leading character that makes a spreadsheet treat a cell as a formula. */
const FORMULA_START = /^[=+\-@]/

/** Untrusted input as short plain text, with no control characters or markup. */
export function plainText(value: unknown): string {
  if (typeof value !== "string") return ""
  return value
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .trim()
    .slice(0, TRACKER_FIELD_MAX_LENGTH)
}

/** `plainText` that is also safe to write into a spreadsheet cell. */
export function spreadsheetText(value: unknown): string {
  const text = plainText(value)
  return FORMULA_START.test(text) ? `'${text}` : text
}
