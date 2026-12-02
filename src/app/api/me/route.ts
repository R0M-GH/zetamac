// The signed-in player's account: pick or change the username, or delete
// everything.
import { cookies } from 'next/headers';
import { z } from 'zod';
import { guard } from '@/lib/server/guard';
import { BodyError, fail, ok, readJson } from '@/lib/server/http';
import { hit, HOUR } from '@/lib/server/ratelimit';
import { expiredCookie, SESSION_COOKIE } from '@/lib/server/session';
import { deleteUser, setUsername } from '@/lib/server/users';

const MAX_RENAMES = 10; // per player per hour
const bodySchema = z.object({ username: z.string().max(100) });

export async function PATCH(req: Request) {
    const auth = await guard(req, { signedIn: true });
    if (auth instanceof Response) return auth;
    if (!(await hit(`rename:${auth.user.id}`, MAX_RENAMES, HOUR))) return fail(429, 'Too many changes. Try again later.');
    let body: unknown;
    try {
        body = await readJson(req, 1024);
    } catch (err) {
        return fail(400, err instanceof BodyError ? err.message : 'Bad request.');
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return fail(400, 'Send { "username": "..." }.');
    const result = await setUsername(auth.user.id, parsed.data.username);
    if (!result.ok) return fail(400, result.error);
    return ok({ username: result.username });
}

export async function DELETE(req: Request) {
    const auth = await guard(req, { signedIn: true });
    if (auth instanceof Response) return auth;
    await deleteUser(auth.user.id);
    (await cookies()).set(SESSION_COOKIE, '', expiredCookie());
    return ok({ deleted: true });
}
