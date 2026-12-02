// Local development only: sign in as a made-up player without Google, so the
// app can be tried end to end before an OAuth client exists. Off unless
// `next dev` runs with ZETAMAC_DEV_LOGIN=1, and then only for requests
// addressed to localhost. In a production build this always 404s.
import { cookies } from 'next/headers';
import { z } from 'zod';
import { guard } from '@/lib/server/guard';
import { BodyError, fail, ok, readJson } from '@/lib/server/http';
import { cookieOptions, createSession, SESSION_COOKIE } from '@/lib/server/session';
import { upsertGoogleUser } from '@/lib/server/users';

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const bodySchema = z.object({ name: z.string().regex(/^[a-z0-9]{1,20}$/) });

function devLoginAllowed(req: Request): boolean {
    return process.env.NODE_ENV === 'development' && process.env.ZETAMAC_DEV_LOGIN === '1' && LOCAL_HOST.test(req.headers.get('host') ?? '');
}

export async function POST(req: Request) {
    const auth = await guard(req);
    if (auth instanceof Response) return auth;
    if (!devLoginAllowed(req)) return fail(404, 'Not found.');
    let body: unknown;
    try {
        body = await readJson(req, 1024);
    } catch (err) {
        return fail(400, err instanceof BodyError ? err.message : 'Bad request.');
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return fail(400, 'name: 1 to 20 lowercase letters or digits.');
    const user = await upsertGoogleUser(`dev:${parsed.data.name}`);
    const session = await createSession(user.id);
    (await cookies()).set(SESSION_COOKIE, session.token, cookieOptions({ expires: session.expires }));
    return ok({ username: user.username });
}
