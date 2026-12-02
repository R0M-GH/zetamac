// npm test: the repositories against real Postgres (PGlite in-process, on a
// throwaway port and in-memory data), migrations included.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import postgres from 'postgres';
import { migrate } from './migrate.mjs';

const PORT = 54_000 + Math.floor(Math.random() * 1000);
const pg = await PGlite.create();
const server = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: PORT, maxConnections: 10 });
await server.start();
process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${PORT}/postgres`;

const { DEFAULT_CONFIG } = await import('../src/lib/game/config.ts');
const { playerStats } = await import('../src/lib/game/stats.ts');
const { db } = await import('../src/lib/server/db.ts');
const users = await import('../src/lib/server/users.ts');
const sessions = await import('../src/lib/server/session.ts');
const games = await import('../src/lib/server/games.ts');

const sql = () => db();
const PRACTICE = { ...DEFAULT_CONFIG, durationSec: 30 };

before(async () => {
    const admin = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
    assert.deepEqual(await migrate(admin), ['001_init.sql']);
    assert.deepEqual(await migrate(admin), [], 'second run applies nothing');
    await admin.end();
});

after(async () => {
    await db().end();
    await server.stop();
    await pg.close();
});

let n = 0;
async function player(name) {
    const u = await users.upsertGoogleUser(`sub-${++n}`);
    if (name) assert.equal((await users.setUsername(u.id, name)).ok, true);
    return { ...u, username: name ?? null };
}

/** Starts a game and backdates it so it has just ended. */
async function playedGame(userId, config, times, { daysAgo = 0 } = {}) {
    const g = await games.startGame(userId, config);
    await sql()`update zetamac.games set started_at = now() - ${g.durationMs + 200}::int * interval '1 millisecond' where id = ${g.id}`;
    const out = await games.finishGame(userId, g.id, times);
    if (daysAgo) {
        await sql()`update zetamac.games set started_at = started_at - ${daysAgo}::int * interval '1 day',
            finished_at = finished_at - ${daysAgo}::int * interval '1 day' where id = ${g.id}`;
    }
    return { ...g, out };
}

const run = (count, gap = 900) => Array.from({ length: count }, (_, i) => (i + 1) * gap);

test('a Google account maps to one player, however often they sign in', async () => {
    const a = await users.upsertGoogleUser('google-123');
    const b = await users.upsertGoogleUser('google-123');
    assert.equal(a.id, b.id);
    assert.equal(a.username, null);
});

test('usernames are validated and unique regardless of case', async () => {
    const a = await player();
    const b = await player();
    assert.deepEqual(await users.setUsername(a.id, '  Speedy_1 '), { ok: true, username: 'Speedy_1' });
    assert.equal((await users.setUsername(b.id, 'speedy_1')).ok, false);
    assert.equal((await users.setUsername(b.id, 'ab')).ok, false);
    assert.equal((await users.setUsername(b.id, 'has space')).ok, false);
    assert.equal((await users.setUsername(b.id, 'Admin')).ok, false);
    assert.equal((await users.setUsername(b.id, 'x'.repeat(21))).ok, false);
});

test('sessions: created, found by token, ended, and expired ones refused', async () => {
    const p = await player('session_user');
    const { token } = await sessions.createSession(p.id);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.deepEqual(await sessions.userForToken(token), { id: p.id, username: 'session_user' });
    assert.equal(await sessions.userForToken('not-a-token'), null);
    assert.equal(await sessions.userForToken(undefined), null);
    const [{ count }] = await sql()`select count(*)::int as count from zetamac.sessions where token_hash = ${token}`;
    assert.equal(count, 0, 'the raw token is never stored');

    await sessions.endSession(token);
    assert.equal(await sessions.userForToken(token), null);

    const second = await sessions.createSession(p.id);
    await sql()`update zetamac.sessions set expires_at = now() - interval '1 second'`;
    assert.equal(await sessions.userForToken(second.token), null);
});

test('a finished game is scored, saved once, and reports best and rank', async () => {
    const p = await player('finisher');
    const g = await playedGame(p.id, DEFAULT_CONFIG, run(40));
    assert.equal(g.ranked, true);
    assert.equal(g.out.ok, true);
    assert.deepEqual(g.out.game, { score: 40, ranked: true, best: 40, previousBest: null, rank: g.out.game.rank });
    assert.ok(g.out.game.rank >= 1);
    const tie = await playedGame(p.id, DEFAULT_CONFIG, run(40));
    assert.equal(tie.out.game.previousBest, 40, 'a tie is not a new best');
    const again = await games.finishGame(p.id, g.id, run(40));
    assert.deepEqual(again, { ok: false, status: 404, error: 'Game not found or already finished.' });
});

test('a game can only be handed in by its player, after its time is up', async () => {
    const p = await player('honest');
    const other = await player('intruder');
    const g = await games.startGame(p.id, DEFAULT_CONFIG);
    assert.equal((await games.finishGame(other.id, g.id, run(5))).status, 404, "someone else's game");
    const early = await games.finishGame(p.id, g.id, run(5));
    assert.equal(early.ok, false);
    assert.equal(early.status, 422);
    const [{ count }] = await sql()`select count(*)::int as count from zetamac.games where id = ${g.id}`;
    assert.equal(count, 0, 'a refused run is discarded');
});

test('impossible timing is refused', async () => {
    const p = await player('bot_like');
    const g = await playedGame(p.id, DEFAULT_CONFIG, run(500, 100));
    assert.equal(g.out.ok, false);
});

test('practice settings are saved but never ranked', async () => {
    const p = await player('practicer');
    const g = await playedGame(p.id, PRACTICE, run(20, 1000));
    assert.equal(g.out.ok, true);
    assert.equal(g.out.game.ranked, false);
    assert.equal(g.out.game.rank, null);
    assert.equal(await games.rankedBest(p.id), null);
});

test('the leaderboard shows each player once, best first, without hidden players', async () => {
    await sql()`delete from zetamac.games`;
    const a = await player('alpha');
    const b = await player('bravo');
    const c = await player('charlie');
    const hidden = await player('hidden_one');
    await playedGame(a.id, DEFAULT_CONFIG, run(50));
    await playedGame(a.id, DEFAULT_CONFIG, run(70));
    await playedGame(b.id, DEFAULT_CONFIG, run(60));
    await playedGame(c.id, DEFAULT_CONFIG, run(90), { daysAgo: 10 });
    await playedGame(c.id, PRACTICE, run(25, 1000));
    await playedGame(hidden.id, DEFAULT_CONFIG, run(100));
    await sql()`update zetamac.users set hidden = true where id = ${hidden.id}`;

    const all = await games.leaderboard('all');
    assert.deepEqual(all.map((r) => [r.rank, r.username, r.score]), [
        [1, 'charlie', 90],
        [2, 'alpha', 70],
        [3, 'bravo', 60]
    ]);
    const week = await games.leaderboard('week');
    assert.deepEqual(week.map((r) => r.username), ['alpha', 'bravo']);
    assert.equal(await games.rankedBest(a.id), 70);

    const d = await player('delta');
    const g = await playedGame(d.id, DEFAULT_CONFIG, run(65));
    assert.equal(g.out.game.rank, 3, 'behind charlie and alpha; hidden players never count');
});

test('stats replay each game: history, per-op times, slowest problems', async () => {
    const p = await player('statsy');
    await playedGame(p.id, DEFAULT_CONFIG, run(30));
    await playedGame(p.id, DEFAULT_CONFIG, run(36));
    await playedGame(p.id, PRACTICE, run(10, 2000));
    const stats = playerStats(await games.recentGames(p.id, 100));
    assert.equal(stats.games, 3);
    assert.equal(stats.rankedGames, 2);
    assert.equal(stats.best, 36);
    assert.equal(stats.recentAverage, 33);
    assert.deepEqual(stats.history.map((h) => h.score), [30, 36]);
    assert.equal(stats.byOp.reduce((s, o) => s + o.count, 0), 76);
    assert.equal(stats.slowest[0].ms, 2000);
});

test('deleting an account deletes its sessions and games', async () => {
    const p = await player('leaver');
    await sessions.createSession(p.id);
    await playedGame(p.id, DEFAULT_CONFIG, run(10));
    await users.deleteUser(p.id);
    const [{ s }] = await sql()`select count(*)::int as s from zetamac.sessions where user_id = ${p.id}`;
    const [{ g }] = await sql()`select count(*)::int as g from zetamac.games where user_id = ${p.id}`;
    assert.equal(s + g, 0);
});

test('the API roles get no access to the schema, when they exist', async () => {
    const [{ rls }] = await sql()`
        select bool_and(relrowsecurity) as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'zetamac' and c.relkind = 'r'`;
    assert.equal(rls, true, 'row level security on every table');
});
