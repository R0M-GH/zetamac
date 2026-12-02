// Hands in a finished game: checked against the server's clock and the
// timing rules (src/lib/game/run.ts), then saved once.
import { finishGame, timesSchema } from '@/lib/server/games';
import { guard } from '@/lib/server/guard';
import { BodyError, fail, ok, readJson } from '@/lib/server/http';
import { hit, HOUR } from '@/lib/server/ratelimit';

const MAX_FINISHES = 240; // per player per hour
const BODY_LIMIT = 64 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await guard(req, { signedIn: true, username: true });
    if (auth instanceof Response) return auth;
    const { id } = await params;
    if (!UUID.test(id)) return fail(404, 'Game not found.');
    if (!(await hit(`finish:${auth.user.id}`, MAX_FINISHES, HOUR))) return fail(429, 'Too many games this hour. Take a break.');
    let body: unknown;
    try {
        body = await readJson(req, BODY_LIMIT);
    } catch (err) {
        return fail(400, err instanceof BodyError ? err.message : 'Bad request.');
    }
    const parsed = timesSchema.safeParse(body);
    if (!parsed.success) return fail(400, 'Invalid answer times.');
    const outcome = await finishGame(auth.user.id, id, parsed.data.times);
    if (!outcome.ok) return fail(outcome.status, outcome.error);
    return ok(outcome.game);
}
