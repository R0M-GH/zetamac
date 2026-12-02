import { cookies } from 'next/headers';
import { guard } from '@/lib/server/guard';
import { ok } from '@/lib/server/http';
import { endSession, expiredCookie, SESSION_COOKIE } from '@/lib/server/session';

export async function POST(req: Request) {
    const auth = await guard(req);
    if (auth instanceof Response) return auth;
    const jar = await cookies();
    await endSession(jar.get(SESSION_COOKIE)?.value);
    jar.set(SESSION_COOKIE, '', expiredCookie());
    return ok({ signedOut: true });
}
