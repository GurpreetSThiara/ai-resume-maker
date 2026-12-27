import { NextResponse } from 'next/server'
import { MESSAGES } from '@/constants/messages'

/**
 * Switched off until the AI features ship.
 *
 * This proxy forwarded any model and any size of prompt to the server's
 * OpenRouter key while charging a flat estimate against the caller's budget, so
 * a signed-in user could spend far more than the limit. Before restoring it,
 * allow-list the models, cap the input and output size, and reserve the budget
 * before making the call.
 */
export async function POST() {
  return NextResponse.json({ error: MESSAGES.AI_UNAVAILABLE }, { status: 503 })
}
