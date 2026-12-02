// Checking a finished run, and the per-problem breakdown behind the stats.
//
// A signed-in game starts on the server, which picks the seed and notes the
// start time. The browser sends back only when each answer landed (ms since
// its own start). The server can't see keystrokes, so this can't stop a bot,
// but it rejects anything a person couldn't have played: answers faster than
// MIN_GAP_MS apart, a pace faster than MIN_AVG_GAP_MS on average (well past
// the best human scores), answers after the clock ran out, or a run handed in
// before its time was up.
import { OPS, type GameConfig, type Op } from './config';
import { problemsFor, type Problem } from './problems';

/** The fastest plausible time between two accepted answers. */
export const MIN_GAP_MS = 250;
/** The fastest plausible average pace over a whole run (240 answers in two minutes). */
export const MIN_AVG_GAP_MS = 500;
/** How early (by the server's clock) a run may be handed in. */
export const EARLY_SLACK_MS = 500;
/** How long after its end a run may still be handed in. */
export const SUBMIT_WINDOW_MS = 2 * 60 * 1000;

export type RunCheck = { ok: true; score: number } | { ok: false; reason: string };

export function maxScore(durationMs: number): number {
    return Math.floor(durationMs / MIN_AVG_GAP_MS);
}

/**
 * `times`: when each answer was accepted, ms since the game began.
 * `elapsedMs`: server time between start and hand-in.
 */
export function checkRun(times: readonly number[], durationMs: number, elapsedMs: number): RunCheck {
    if (elapsedMs < durationMs - EARLY_SLACK_MS) return { ok: false, reason: 'The game is still running.' };
    if (elapsedMs > durationMs + SUBMIT_WINDOW_MS) return { ok: false, reason: 'This game expired.' };
    if (times.length > maxScore(durationMs)) return { ok: false, reason: 'Too many answers.' };
    let prev = 0;
    for (const t of times) {
        if (!Number.isInteger(t) || t > durationMs) return { ok: false, reason: 'Answer outside the game.' };
        if (t - prev < MIN_GAP_MS) return { ok: false, reason: 'Answers too close together.' };
        prev = t;
    }
    return { ok: true, score: times.length };
}

export type Solved = Problem & { ms: number };

/** Each answered problem with the time it took. */
export function solvedProblems(seed: string, config: GameConfig, times: readonly number[]): Solved[] {
    const problems = problemsFor(seed, config, times.length);
    return problems.map((p, i) => ({ ...p, ms: times[i] - (i === 0 ? 0 : times[i - 1]) }));
}

export type OpSummary = { op: Op; count: number; avgMs: number };

/** Average time per operation, in canonical op order, skipping ops never seen. */
export function summarizeByOp(solved: readonly Solved[]): OpSummary[] {
    return OPS.flatMap((op) => {
        const mine = solved.filter((s) => s.op === op);
        if (!mine.length) return [];
        const avgMs = Math.round(mine.reduce((sum, s) => sum + s.ms, 0) / mine.length);
        return [{ op, count: mine.length, avgMs }];
    });
}

/** The `n` slowest problems, slowest first. */
export function slowest(solved: readonly Solved[], n: number): Solved[] {
    return [...solved].sort((a, b) => b.ms - a.ms).slice(0, n);
}
