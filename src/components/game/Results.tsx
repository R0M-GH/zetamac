'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { OP_LABEL, type GameConfig } from '@/lib/game/config';
import { slowest, solvedProblems, summarizeByOp } from '@/lib/game/run';

export type SaveState =
    | { status: 'saving' }
    | { status: 'saved'; score: number; ranked: boolean; best: number; previousBest: number | null; rank: number | null }
    | { status: 'error'; message: string }
    | { status: 'guest'; previousBest: number | null };

type Props = {
    seed: string;
    config: GameConfig;
    times: number[];
    save: SaveState;
    onAgain: () => void;
    onSettings: () => void;
};

/** Ignore Enter for a moment so a keystroke meant for the last problem doesn't restart. */
const ENTER_GRACE_MS = 800;
const SLOWEST_SHOWN = 5;

const secs = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

function SaveLine({ save, score }: { save: SaveState; score: number }) {
    switch (save.status) {
        case 'saving':
            return <p className="muted">Saving…</p>;
        case 'error':
            return (
                <p className="error" role="alert">
                    Not saved: {save.message}
                </p>
            );
        case 'guest': {
            const newBest = save.previousBest === null || score > save.previousBest;
            return (
                <p className="muted">
                    {newBest && save.previousBest !== null ? 'New best on this device! ' : ''}
                    Guest scores stay on this device. <a href="/api/auth/google">Sign in with Google</a> to save them and join the leaderboard.
                </p>
            );
        }
        case 'saved':
            return (
                <p className="muted">
                    {save.previousBest !== null && save.score > save.previousBest ? 'New personal best! ' : `Best: ${save.best}. `}
                    {save.ranked && save.rank !== null ? (
                        <>
                            You are <strong>#{save.rank}</strong> on the <Link href="/leaderboard?range=all">all-time leaderboard</Link>.
                        </>
                    ) : (
                        'Practice game: saved to your stats, not the leaderboard.'
                    )}
                </p>
            );
    }
}

export function Results({ seed, config, times, save, onAgain, onSettings }: Props) {
    const solved = useMemo(() => solvedProblems(seed, config, times), [seed, config, times]);
    const byOp = useMemo(() => summarizeByOp(solved), [solved]);
    const slow = useMemo(() => slowest(solved, SLOWEST_SHOWN), [solved]);

    useEffect(() => {
        const shownAt = performance.now();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Enter' && performance.now() - shownAt > ENTER_GRACE_MS) onAgain();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onAgain]);

    return (
        <section className="card results" aria-label="Results">
            <p className="muted">Score</p>
            <p className="score num">{times.length}</p>
            <SaveLine save={save} score={times.length} />

            {solved.length > 0 && (
                <div className="results-grid">
                    <div>
                        <h2>Average time</h2>
                        <ul className="bars">
                            {byOp.map((o) => (
                                <li key={o.op}>
                                    <span>{OP_LABEL[o.op]}</span>
                                    <span className="num">{secs(o.avgMs)}</span>
                                    <span className="muted num">×{o.count}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div>
                        <h2>Slowest</h2>
                        <ul className="bars">
                            {slow.map((s, i) => (
                                <li key={i}>
                                    <span className="num">
                                        {s.text} = {s.answer}
                                    </span>
                                    <span className="num">{secs(s.ms)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}

            <div className="results-actions">
                <button type="button" className="primary" onClick={onAgain}>
                    Play again <kbd>Enter</kbd>
                </button>
                <button type="button" className="secondary" onClick={onSettings}>
                    Change settings
                </button>
            </div>
        </section>
    );
}
