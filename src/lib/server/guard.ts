// Who is calling, and may they. Every API route handler calls guard() first
// (scripts/guard.test.mjs fails the build when one forgets):
//
//   - state-changing requests must come from our own pages (CSRF header and
//     same-origin Origin), signed in or not;
//   - `signedIn` routes need a session; `username` routes also need the
//     player to have picked a username.
import 'server-only';
import { cookies } from 'next/headers';
import { fail, isSameOriginRequest } from './http';
import { SESSION_COOKIE, userForToken, type User } from './session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

type GuardOptions = { signedIn?: boolean; username?: boolean };
export type Caller = { user: User | null };
export type SignedInCaller = { user: User };

export async function guard(req: Request, opts: GuardOptions & { signedIn: true }): Promise<SignedInCaller | Response>;
export async function guard(req: Request, opts?: GuardOptions): Promise<Caller | Response>;
export async function guard(req: Request, opts: GuardOptions = {}): Promise<Caller | Response> {
    if (!SAFE_METHODS.has(req.method) && !isSameOriginRequest(req)) return fail(403, 'Forbidden.');
    const user = await currentUser();
    if ((opts.signedIn || opts.username) && !user) return fail(401, 'Sign in first.');
    if (opts.username && !user?.username) return fail(403, 'Pick a username first.');
    return { user };
}

/** The signed-in player for this request (pages and handlers), or null. */
export async function currentUser(): Promise<User | null> {
    const jar = await cookies();
    return userForToken(jar.get(SESSION_COOKIE)?.value);
}
