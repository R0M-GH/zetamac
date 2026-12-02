// fetch() for our own API: sends the CSRF header and unwraps the envelope.
'use client';

type Envelope<T> = { success: boolean; data: T | null; error: string | null };

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number
    ) {
        super(message);
    }
}

export async function api<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
    let res: Response;
    try {
        res = await fetch(path, {
            method: init.method,
            headers: { 'content-type': 'application/json', 'x-zetamac': '1' },
            body: init.body === undefined ? undefined : JSON.stringify(init.body),
            credentials: 'same-origin'
        });
    } catch {
        throw new ApiError('Could not reach the server. Check your connection.', 0);
    }
    const envelope = (await res.json().catch(() => null)) as Envelope<T> | null;
    if (!res.ok || !envelope?.success) throw new ApiError(envelope?.error ?? `Request failed (${res.status}).`, res.status);
    return envelope.data as T;
}
