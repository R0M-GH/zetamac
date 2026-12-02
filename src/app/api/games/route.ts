// Starts a saved game: the server picks the seed and starts the clock.
import { z } from 'zod';
import { configSchema } from '@/lib/game/config';
import { startGame } from '@/lib/server/games';
import { guard } from '@/lib/server/guard';
import { BodyError, fail, ok, readJson } from '@/lib/server/http';
import { hit, HOUR } from '@/lib/server/ratelimit';

const MAX_STARTS = 120; // per player per hour
const bodySchema = z.object({ config: configSchema });

export async function POST(req: Request) {
    const auth = await guard(req, { signedIn: true, username: true });
    if (auth instanceof Response) return auth;
    if (!(await hit(`start:${auth.user.id}`, MAX_STARTS, HOUR))) return fail(429, 'Too many games this hour. Take a break.');
    let body: unknown;
    try {
        body = await readJson(req, 2048);
    } catch (err) {
        return fail(400, err instanceof BodyError ? err.message : 'Bad request.');
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return fail(400, 'Invalid game settings.');
    return ok(await startGame(auth.user.id, parsed.data.config), { status: 201 });
}
