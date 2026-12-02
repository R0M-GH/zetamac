// Starts "Sign in with Google": remembers the PKCE verifier, state and nonce
// in a short-lived cookie, then sends the player to Google.
import { NextResponse } from 'next/server';
import { googleEnabled, OAUTH_COOKIE, oauthCookieOptions, publicOrigin, encodeChecks, startGoogleSignIn } from '@/lib/server/google';
import { guard } from '@/lib/server/guard';
import { clientIp } from '@/lib/server/http';
import { hit, MINUTE } from '@/lib/server/ratelimit';

const MAX_STARTS = 30; // per IP per 15 minutes

export async function GET(req: Request) {
    const auth = await guard(req);
    if (auth instanceof Response) return auth;
    const home = new URL('/', publicOrigin());
    if (!googleEnabled()) return NextResponse.redirect(new URL('/?signin=unavailable', home));
    if (!(await hit(`oauth:${clientIp(req)}`, MAX_STARTS, 15 * MINUTE))) return NextResponse.redirect(new URL('/?signin=busy', home));
    try {
        const { url, checks } = await startGoogleSignIn();
        const res = NextResponse.redirect(url);
        res.cookies.set(OAUTH_COOKIE, encodeChecks(checks), oauthCookieOptions());
        res.headers.set('Cache-Control', 'no-store');
        return res;
    } catch (err) {
        console.error('zetamac: could not start Google sign-in', err);
        return NextResponse.redirect(new URL('/?signin=failed', home));
    }
}
