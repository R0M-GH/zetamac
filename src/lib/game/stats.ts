// A player's stats from their finished games (pure, so it's tested without a
// database). Times per problem come from replaying each game's seed.
import type { GameConfig } from './config';
import { slowest, solvedProblems, summarizeByOp, type OpSummary, type Solved } from './run';

export type FinishedGameLike = { seed: string; config: GameConfig; ranked: boolean; score: number; times: number[]; finishedAt: Date };

export type PlayerStats = {
    games: number;
    rankedGames: number;
    best: number | null;
    recentAverage: number | null;
    /** Ranked scores, oldest first. */
    history: { score: number; at: string }[];
    /** From the newest BREAKDOWN_GAMES games. */
    byOp: OpSummary[];
    slowest: Solved[];
    breakdownGames: number;
};

export const RECENT_RANKED = 10;
export const BREAKDOWN_GAMES = 25;
export const SLOWEST_SHOWN = 10;

/** `games` newest first, as the repository returns them. */
export function playerStats(games: readonly FinishedGameLike[]): PlayerStats {
    const ranked = games.filter((g) => g.ranked);
    const recent = ranked.slice(0, RECENT_RANKED);
    const sample = games.slice(0, BREAKDOWN_GAMES);
    const solved = sample.flatMap((g) => solvedProblems(g.seed, g.config, g.times));
    return {
        games: games.length,
        rankedGames: ranked.length,
        best: ranked.length ? Math.max(...ranked.map((g) => g.score)) : null,
        recentAverage: recent.length ? Math.round((recent.reduce((n, g) => n + g.score, 0) / recent.length) * 10) / 10 : null,
        history: ranked.map((g) => ({ score: g.score, at: g.finishedAt.toISOString() })).reverse(),
        byOp: summarizeByOp(solved),
        slowest: slowest(solved, SLOWEST_SHOWN),
        breakdownGames: sample.length
    };
}
