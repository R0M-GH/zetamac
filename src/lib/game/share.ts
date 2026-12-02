// The "copy result" text: a short, spoiler-free summary people can paste into
// a chat, with a row of colored squares showing their pace through the game.
import { isRanked, OP_SYMBOL, OPS, type GameConfig, type Op } from './config';

/** How a slice of the game went: answers per slice, judged by seconds per answer. */
export type Pace = 'fast' | 'steady' | 'slow' | 'none';

/** The game is cut into this many equal slices for the pace row. */
export const PACE_SLICES = 12;
/** At most this many seconds per answer counts as fast, then steady; slower is slow. */
const FAST_SECONDS = 2;
const STEADY_SECONDS = 3.5;

export const PACE_EMOJI: Record<Pace, string> = { fast: '🟩', steady: '🟨', slow: '🟥', none: '⬛' };
export const PACE_LABEL: Record<Pace, string> = {
    fast: `${FAST_SECONDS}s or less per answer`,
    steady: `up to ${STEADY_SECONDS}s per answer`,
    slow: `slower than ${STEADY_SECONDS}s`,
    none: 'no answers'
};

/** One Pace per slice of the game, from the times answers landed (ms since the start). */
export function paceRow(times: readonly number[], durationMs: number, slices = PACE_SLICES): Pace[] {
    const sliceMs = durationMs / slices;
    const counts = new Array<number>(slices).fill(0);
    for (const t of times) counts[Math.min(slices - 1, Math.floor(t / sliceMs))] += 1;
    return counts.map((n) => {
        if (n === 0) return 'none';
        const perAnswer = sliceMs / 1000 / n;
        if (perAnswer <= FAST_SECONDS) return 'fast';
        return perAnswer <= STEADY_SECONDS ? 'steady' : 'slow';
    });
}

/** 30 → "0:30", 120 → "2:00". */
export function clock(seconds: number): string {
    const s = Math.max(0, Math.ceil(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export type ShareInput = {
    config: GameConfig;
    /** When each answer landed, ms since the start. */
    times: readonly number[];
    /** Problems solved per operation. */
    counts: Partial<Record<Op, number>>;
    date: Date;
    host: string;
    newBest?: boolean;
    rank?: number | null;
};

export function shareText({ config, times, counts, date, host, newBest = false, rank = null }: ShareInput): string {
    const score = times.length;
    const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const kind = isRanked(config) ? 'ranked' : 'practice';
    const extras = [newBest ? '🏆 new best' : '', rank ? `#${rank} all-time` : ''].filter(Boolean);
    const ops = OPS.filter((op) => config.ops.includes(op))
        .map((op) => `${OP_SYMBOL[op]}${counts[op] ?? 0}`)
        .join(' ');
    const avg = score ? ` · ${(times[score - 1] / score / 1000).toFixed(1)}s avg` : '';
    return [
        `Mental Math · ${day}`,
        `${score} in ${clock(config.durationSec)} · ${kind}${extras.length ? ` · ${extras.join(' · ')}` : ''}`,
        paceRow(times, config.durationSec * 1000)
            .map((p) => PACE_EMOJI[p])
            .join(''),
        `${ops}${avg}`,
        host
    ].join('\n');
}
