// Google sends the player back here. Checks state, PKCE and the ID token,
// finds or creates the player by Google's account id, and starts a session.
import { NextResponse, type NextRequest } from 'next/server';
import { decodeChecks, finishGoogleSignIn, OAUTH_COOKIE, publicOrigin } from '@/lib/server/google';
import { guard } from '@/lib/server/guard';
import { clientIp } from '@/lib/server/http';
import { hit, MINUTE } from '@/lib/server/ratelimit';
import { cookieOptions, createSession, expiredCookie, SESSION_COOKIE } from '@/lib/server/session';
import { upsertGoogleUser } from '@/lib/server/users';

const MAX_CALLBACKS = 30; // per IP per 15 minutes

function redirectTo(path: string): NextResponse {
    const res = NextResponse.redirect(new URL(path, publicOrigin()));
    res.cookies.set(OAUTH_COOKIE, '', expiredCookie());
    res.headers.set('Cache-Control', 'no-store');
    return res;
}

export async function GET(req: NextRequest) {
    const auth = await guard(req);
    if (auth instanceof Response) return auth;
    // The player pressed Cancel on Google's page.
    if (req.nextUrl.searchParams.has('error')) return redirectTo('/');
    if (!(await hit(`oauth-cb:${clientIp(req)}`, MAX_CALLBACKS, 15 * MINUTE))) return redirectTo('/?signin=busy');
    const checks = decodeChecks(req.cookies.get(OAUTH_COOKIE)?.value);
    if (!checks) return redirectTo('/?signin=expired');

    let sub: string;
    try {
        sub = await finishGoogleSignIn(req.nextUrl.search, checks);
    } catch (err) {
        console.error('zetamac: Google sign-in failed', err);
        return redirectTo('/?signin=failed');
    }

    const user = await upsertGoogleUser(sub);
    const session = await createSession(user.id);
    const res = redirectTo(user.username ? '/' : '/welcome');
    res.cookies.set(SESSION_COOKIE, session.token, cookieOptions({ expires: session.expires }));
    return res;
}
