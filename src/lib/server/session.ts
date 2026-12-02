// Sign-in sessions: a random token in an HttpOnly cookie, and only its
// SHA-256 in the database. Signing out deletes the row; deleting the account
// deletes them all.
import 'server-only';
import { db } from './db';

// __Host- in production: Secure, path=/, no Domain, so no sibling
// *.rohanmalla.com site can set or overwrite it. (Plain HTTP on localhost
// can't hold a __Host- cookie, hence the dev name.)
const PROD = process.env.NODE_ENV === 'production';
export const SESSION_COOKIE = PROD ? '__Host-zetamac_session' : 'zetamac_session';
export const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type User = { id: string; username: string | null };

export function base64url(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64url');
}

export async function sha256Hex(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Buffer.from(digest).toString('hex');
}

export async function createSession(userId: string): Promise<{ token: string; expires: Date }> {
    const token = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const expires = new Date(Date.now() + SESSION_MS);
    const sql = db();
    await sql`insert into zetamac.sessions (token_hash, user_id, expires_at) values (${await sha256Hex(token)}, ${userId}, ${expires})`;
    if (Math.random() < 0.05) await sql`delete from zetamac.sessions where expires_at < now()`;
    return { token, expires };
}

/** The signed-in player for a cookie value, or null. */
export async function userForToken(token: string | undefined): Promise<User | null> {
    if (!token || !TOKEN_PATTERN.test(token)) return null;
    const [row] = await db()<User[]>`
        select u.id, u.username
        from zetamac.sessions s join zetamac.users u on u.id = s.user_id
        where s.token_hash = ${await sha256Hex(token)} and s.expires_at > now()`;
    return row ?? null;
}

export async function endSession(token: string | undefined): Promise<void> {
    if (!token || !TOKEN_PATTERN.test(token)) return;
    await db()`delete from zetamac.sessions where token_hash = ${await sha256Hex(token)}`;
}

export type CookieOptions = {
    httpOnly: true;
    secure: boolean;
    sameSite: 'lax';
    path: '/';
    expires?: Date;
    maxAge?: number;
};

/**
 * SameSite=Lax, not Strict: a player following a link here from elsewhere
 * should arrive signed in. Every state change also needs the CSRF header and
 * a same-origin Origin (src/lib/server/guard.ts).
 */
export function cookieOptions(extra: Partial<CookieOptions> = {}): CookieOptions {
    return { httpOnly: true, secure: PROD, sameSite: 'lax', path: '/', ...extra };
}

/**
 * Options that expire a cookie. Next's cookies.delete() omits Secure, and a
 * browser ignores a __Host- cookie without it, so set an empty, expired one.
 */
export const expiredCookie = () => cookieOptions({ maxAge: 0 });
