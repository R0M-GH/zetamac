// Pages get their Content-Security-Policy here: a fresh nonce per request,
// which Next puts on its own scripts, so no other script can run (no
// 'unsafe-inline'). Nothing is gated here: the game is public, and each
// route handler checks the session and CSRF itself (src/lib/server/guard.ts).
import { NextResponse, type NextRequest } from 'next/server';

const DEV = process.env.NODE_ENV === 'development';

function pageCsp(nonce: string): string {
    return [
        "default-src 'self'",
        // React's dev build needs eval for stack traces; production never does.
        `script-src 'nonce-${nonce}' 'strict-dynamic'${DEV ? " 'unsafe-eval'" : ''}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        // The sign-in button posts nowhere; it links to /api/auth/google, which redirects to Google.
        "form-action 'self'",
        "frame-ancestors 'none'"
    ].join('; ');
}

export function proxy(req: NextRequest) {
    if (req.nextUrl.pathname.startsWith('/api/')) return NextResponse.next();
    const nonce = btoa(crypto.randomUUID());
    const csp = pageCsp(nonce);
    const headers = new Headers(req.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
}

export const config = { matcher: ['/((?!_next/static/|_next/image|icon\\.svg$).*)'] };
