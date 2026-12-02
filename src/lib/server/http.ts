// Response envelope, request-body limits and the CSRF check shared by every
// route handler.
import { NextResponse } from 'next/server';

/** Our own fetches send this; a cross-site form or <img> can't. */
export const CSRF_HEADER = 'x-zetamac';

export type Envelope<T> = { success: boolean; data: T | null; error: string | null };

function noStore(init?: ResponseInit): ResponseInit {
    const headers = new Headers(init?.headers);
    if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store');
    return { ...init, headers };
}

export function ok<T>(data: T, init?: ResponseInit) {
    return NextResponse.json<Envelope<T>>({ success: true, data, error: null }, noStore(init));
}

export function fail(status: number, error: string) {
    return NextResponse.json<Envelope<null>>({ success: false, data: null, error }, noStore({ status }));
}

/** A same-origin fetch from our own pages: custom header plus matching Origin. */
export function isSameOriginRequest(req: Request): boolean {
    if (req.headers.get(CSRF_HEADER) !== '1') return false;
    const origin = req.headers.get('origin');
    if (!origin) return false;
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
}

/**
 * The caller's address for rate limits. Vercel sets x-vercel-forwarded-for and
 * x-real-ip itself (a client can't forge them); x-forwarded-for is the last
 * resort. IPv6 is grouped by /64, since one host usually holds a whole /64.
 */
export function clientIp(req: Request): string {
    const raw =
        req.headers.get('x-vercel-forwarded-for')?.split(',')[0] ??
        req.headers.get('x-real-ip') ??
        req.headers.get('x-forwarded-for')?.split(',')[0] ??
        'local';
    const ip = raw.trim().slice(0, 64);
    if (!ip.includes(':')) return ip || 'local';
    return ip.split(':').slice(0, 4).join(':') + '::/64';
}

export class BodyError extends Error {}

/** Reads a JSON body, refusing anything over `limit` bytes or not JSON. */
export async function readJson(req: Request, limit: number): Promise<unknown> {
    const declared = Number(req.headers.get('content-length') ?? 0);
    if (declared > limit) throw new BodyError('Request too large.');
    const text = await req.text();
    if (new TextEncoder().encode(text).length > limit) throw new BodyError('Request too large.');
    try {
        return JSON.parse(text);
    } catch {
        throw new BodyError('Request body must be JSON.');
    }
}
