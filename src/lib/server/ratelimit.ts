// Attempt limits that hold across every server instance: counted in Postgres
// (one upsert per attempt). If the database is unreachable it falls back to
// this instance's memory, so an outage never removes the limit.
import 'server-only';
import { db } from './db';

const memory = new Map<string, { count: number; resetAt: number }>();

function memoryHit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
    for (const [k, v] of memory) if (v.resetAt < now) memory.delete(k);
    const entry = memory.get(key);
    const next = !entry || entry.resetAt < now ? { count: 1, resetAt: now + windowMs } : { ...entry, count: entry.count + 1 };
    memory.set(key, next);
    return next.count <= max;
}

/** Counts one attempt against `key` within `windowMs`; true while still within `max`. */
export async function hit(key: string, max: number, windowMs: number): Promise<boolean> {
    try {
        const sql = db();
        const [row] = await sql<{ count: number }[]>`
            insert into zetamac.rate_limits as r (key, count, reset_at)
            values (${key}, 1, now() + ${windowMs}::int * interval '1 millisecond')
            on conflict (key) do update set
                count = case when r.reset_at < now() then 1 else r.count + 1 end,
                reset_at = case when r.reset_at < now() then excluded.reset_at else r.reset_at end
            returning count`;
        // Old windows are cleared now and then, not on every hit.
        if (Math.random() < 0.02) await sql`delete from zetamac.rate_limits where reset_at < now() - interval '1 day'`;
        return row.count <= max;
    } catch (err) {
        console.error('zetamac: rate limit store unavailable, using memory', err);
        return memoryHit(key, max, windowMs);
    }
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
