// Saved games: started on the server (it picks the seed and starts the
// clock), finished once when the run is handed in and checked, then read
// back for the leaderboard and each player's stats.
import 'server-only';
import { z } from 'zod';
import { configKey, isRanked, RANKED_KEY, type GameConfig } from '@/lib/game/config';
import { randomSeed } from '@/lib/game/rng';
import { checkRun, maxScore } from '@/lib/game/run';
import type postgres from 'postgres';
import { db } from './db';

export type StartedGame = { id: string; seed: string; config: GameConfig; durationMs: number; ranked: boolean };

export async function startGame(userId: string, config: GameConfig): Promise<StartedGame> {
    const durationMs = config.durationSec * 1000;
    const ranked = isRanked(config);
    const seed = randomSeed();
    const sql = db();
    const [row] = await sql<{ id: string }[]>`
        insert into zetamac.games (user_id, seed, config, config_key, ranked, duration_ms)
        values (${userId}, ${seed}, ${sql.json(config)}, ${configKey(config)}, ${ranked}, ${durationMs})
        returning id`;
    // Games abandoned mid-play are cleared now and then.
    if (Math.random() < 0.02) await sql`delete from zetamac.games where finished_at is null and started_at < now() - interval '1 day'`;
    return { id: row.id, seed, config, durationMs, ranked };
}

/** The hand-in body: when each answer landed, ms since the start. */
export const timesSchema = z.object({
    times: z.array(z.number().int().min(0).max(600_000)).max(maxScore(600_000))
});

/** `previousBest`: the player's best under these settings before this game (null if it was the first). */
export type FinishedGame = { score: number; ranked: boolean; best: number; previousBest: number | null; rank: number | null };
export type FinishOutcome = { ok: true; game: FinishedGame } | { ok: false; status: number; error: string };

export async function finishGame(userId: string, gameId: string, times: number[]): Promise<FinishOutcome> {
    return db().begin(async (sql) => {
        const [game] = await sql<{ durationMs: number; elapsedMs: number; ranked: boolean; configKey: string }[]>`
            select duration_ms as "durationMs", ranked, config_key as "configKey",
                   (extract(epoch from (now() - started_at)) * 1000)::int as "elapsedMs"
            from zetamac.games
            where id = ${gameId} and user_id = ${userId} and finished_at is null
            for update`;
        if (!game) return { ok: false, status: 404, error: 'Game not found or already finished.' };
        const check = checkRun(times, game.durationMs, game.elapsedMs);
        if (!check.ok) {
            await sql`delete from zetamac.games where id = ${gameId}`;
            return { ok: false, status: 422, error: check.reason };
        }
        const [{ previousBest }] = await sql<{ previousBest: number | null }[]>`
            select max(score)::int as "previousBest" from zetamac.games
            where user_id = ${userId} and config_key = ${game.configKey} and finished_at is not null`;
        await sql`update zetamac.games set finished_at = now(), score = ${check.score}, times = ${times} where id = ${gameId}`;
        const best = Math.max(previousBest ?? 0, check.score);
        const rank = game.ranked ? await rankOf(sql, best) : null;
        return { ok: true, game: { score: check.score, ranked: game.ranked, best, previousBest, rank } };
    }) as Promise<FinishOutcome>;
}

type Query = postgres.TransactionSql;

/** All-time leaderboard position for a best score: 1 + players with a higher best. */
async function rankOf(sql: Query, best: number): Promise<number> {
    const [{ above }] = await sql<{ above: number }[]>`
        select count(*)::int as above from (
            select g.user_id from zetamac.games g join zetamac.users u on u.id = g.user_id
            where g.ranked and g.finished_at is not null and not u.hidden and u.username is not null
            group by g.user_id having max(g.score) > ${best}
        ) t`;
    return above + 1;
}

export type BoardRange = 'week' | 'all';
export type BoardRow = { rank: number; username: string; score: number; finishedAt: Date };

export const BOARD_SIZE = 50;

/** Each player's best ranked score (earliest wins a tie), best first. */
export async function leaderboard(range: BoardRange, limit = BOARD_SIZE): Promise<BoardRow[]> {
    const since = range === 'week' ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) : null;
    return db()<BoardRow[]>`
        select rank() over (order by b.score desc)::int as rank, u.username, b.score, b.finished_at as "finishedAt"
        from (
            select distinct on (user_id) user_id, score, finished_at
            from zetamac.games
            where ranked and finished_at is not null
              and (${since}::timestamptz is null or finished_at >= ${since}::timestamptz)
            order by user_id, score desc, finished_at asc
        ) b
        join zetamac.users u on u.id = b.user_id
        where not u.hidden and u.username is not null
        order by b.score desc, b.finished_at asc
        limit ${limit}`;
}

const BOARD_TTL_MS = 30_000;
const boardCache = new Map<BoardRange, { at: number; rows: Promise<BoardRow[]> }>();

/**
 * leaderboard() at most once per range per 30 seconds per server instance, so
 * a bot reloading /leaderboard can't turn page views into database load on the
 * shared project. A failed query isn't kept.
 */
export function cachedLeaderboard(range: BoardRange): Promise<BoardRow[]> {
    const hit = boardCache.get(range);
    if (hit && Date.now() - hit.at < BOARD_TTL_MS) return hit.rows;
    const rows = leaderboard(range);
    boardCache.set(range, { at: Date.now(), rows });
    rows.catch(() => boardCache.delete(range));
    return rows;
}

export type GameRow = { id: string; seed: string; config: GameConfig; ranked: boolean; score: number; times: number[]; finishedAt: Date };

/** A player's finished games, newest first. */
export async function recentGames(userId: string, limit: number): Promise<GameRow[]> {
    return db()<GameRow[]>`
        select id, seed, config, ranked, score, times, finished_at as "finishedAt"
        from zetamac.games
        where user_id = ${userId} and finished_at is not null
        order by finished_at desc
        limit ${limit}`;
}

/** A player's best score under the ranked settings, or null. */
export async function rankedBest(userId: string): Promise<number | null> {
    const [row] = await db()<{ best: number | null }[]>`
        select max(score)::int as best from zetamac.games
        where user_id = ${userId} and config_key = ${RANKED_KEY} and finished_at is not null`;
    return row?.best ?? null;
}
