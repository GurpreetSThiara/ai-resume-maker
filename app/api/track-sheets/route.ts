import { NextResponse } from 'next/server'
import { createServerAnonClient } from '@/lib/supabase/server'
import { MESSAGES } from '@/constants/messages'
import { plainText, spreadsheetText } from '@/utils/trackingFields'

/** The account behind the request's bearer token, if it has a valid one. */
async function verifiedEmail(req: Request): Promise<string | null> {
    const token = req.headers.get('authorization')?.match(/^bearer (.+)$/i)?.[1]
    if (!token) return null
    const { data: { user } } = await createServerAnonClient().auth.getUser(token)
    return user?.email ?? null
}

export async function POST(req: Request) {
    try {
        const body = await req.json().catch(() => null)
        if (!body || typeof body !== 'object') {
            return NextResponse.json({ success: false, error: MESSAGES.VALIDATION_FAILED }, { status: 400 })
        }

        const scriptUrl = process.env.NEXT_PUBLIC_GOOGLE_APP_SCRIPT_TRACKER_URL || process.env.GOOGLE_APP_SCRIPT_TRACKER_URL;

        if (!scriptUrl) {
            console.warn('Google App Script URL is not defined for download tracking.');
            return NextResponse.json({ success: false, error: 'Missing Script URL' }, { status: 500 });
        }

        // The script emails `email` when `isLoggedIn` is set, so for that case
        // both come from the verified session and never from the request body.
        const accountEmail = await verifiedEmail(req)
        const payload = {
            name: spreadsheetText(body.name),
            email: accountEmail ?? spreadsheetText(body.email),
            // The script already stores the phone number as text.
            phone: plainText(body.phone),
            linkedin: spreadsheetText(body.linkedin),
            template: spreadsheetText(body.template) || 'Unknown Template',
            isLoggedIn: accountEmail !== null,
            secret: process.env.TRACKER_SHARED_SECRET || ''
        };

        // Send to Google Apps Script silently from the server side
        const response = await fetch(scriptUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        // Using no-cors from client would usually swallow errors, 
        // the server-side fetch will let us appropriately observe it.
        if (response.ok || response.type === 'opaque') {
            return NextResponse.json({ success: true });
        } else {
            return NextResponse.json({ success: false, error: 'Failed to contact Apps Script' }, { status: 500 });
        }
    } catch (error) {
        console.error('Error in /api/track-sheets endpoint:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}
