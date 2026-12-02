'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { isRanked, OP_LABEL, OP_SYMBOL, type GameConfig } from '@/lib/game/config';
import { slowest, solvedProblems, summarizeByOp } from '@/lib/game/run';
import { clock, PACE_LABEL, paceRow, shareText, type Pace } from '@/lib/game/share';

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
const COPIED_MS = 2000;
const LEGEND: Pace[] = ['fast', 'steady', 'slow'];

const secs = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

/** Beat a best that already existed (a first game isn't a "new best"). */
function isNewBest(save: SaveState, score: number): boolean {
    if (save.status === 'guest' || save.status === 'saved') return save.previousBest !== null && score > save.previousBest;
    return false;
}

function ScoreNote({ save, score }: { save: SaveState; score: number }) {
    switch (save.status) {
        case 'saving':
            return <p className="score-note">Saving…</p>;
        case 'error':
            return (
                <p className="score-note error" role="alert">
                    Not saved: {save.message}
                </p>
            );
        case 'guest':
            return (
                <p className="score-note">
                    {save.previousBest !== null && !isNewBest(save, score) ? `Your best on this device is ${save.previousBest}. ` : ''}
                    <a href="/api/auth/google">Sign in</a> to save scores and join the leaderboard.
                </p>
            );
        case 'saved':
            if (!save.ranked) return <p className="score-note">Practice game: saved to your stats, not the leaderboard.</p>;
            return (
                <p className="score-note">
                    {!isNewBest(save, score) && `Your best is ${save.best}. `}
                    See the <Link href="/leaderboard?range=all">leaderboard</Link>.
                </p>
            );
    }
}

/** Copies text, falling back to a hidden textarea where the Clipboard API is missing. */
async function copy(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        return ok;
    }
}

export function Results({ seed, config, times, save, onAgain, onSettings }: Props) {
    const score = times.length;
    const solved = useMemo(() => solvedProblems(seed, config, times), [seed, config, times]);
    const byOp = useMemo(() => summarizeByOp(solved), [solved]);
    const slow = useMemo(() => slowest(solved, SLOWEST_SHOWN), [solved]);
    const pace = useMemo(() => paceRow(times, config.durationSec * 1000), [times, config.durationSec]);
    const newBest = isNewBest(save, score);
    const rank = save.status === 'saved' && save.ranked ? save.rank : null;
    const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
    const [canShare, setCanShare] = useState(false);
    const copiedTimer = useRef<number | undefined>(undefined);

    const text = useMemo(
        () =>
            typeof window === 'undefined'
                ? ''
                : shareText({
                      config,
                      times,
                      counts: Object.fromEntries(byOp.map((o) => [o.op, o.count])),
                      date: new Date(),
                      host: window.location.host,
                      newBest,
                      rank
                  }),
        [config, times, byOp, newBest, rank]
    );

    useEffect(() => {
        setCanShare(typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches);
        return () => window.clearTimeout(copiedTimer.current);
    }, []);

    useEffect(() => {
        const shownAt = performance.now();
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Enter' || performance.now() - shownAt < ENTER_GRACE_MS) return;
            const target = e.target as HTMLElement | null;
            if (target && target !== document.body) return; // Enter on a focused button clicks that button.
            onAgain();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onAgain]);

    async function onCopy() {
        setCopied((await copy(text)) ? 'copied' : 'failed');
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => setCopied('idle'), COPIED_MS);
    }

    async function onShare() {
        try {
            await navigator.share({ text });
        } catch {
            // Closing the share sheet rejects; nothing to do.
        }
    }

    const slowestAvg = Math.max(1, ...byOp.map((o) => o.avgMs));

    return (
        <section className="results" aria-label="Results">
            <div className="score-block">
                <span className="score-label">
                    {isRanked(config) ? 'Ranked' : 'Practice'} · {clock(config.durationSec)}
                </span>
                <p className="score">{score}</p>
                <div className="row" style={{ justifyContent: 'center' }}>
                    {newBest && <span className="chip chip-best">🏆 New best</span>}
                    {rank !== null && <span className="chip chip-accent">#{rank} all-time</span>}
                </div>
                <ScoreNote save={save} score={score} />
            </div>

            <div className="share">
                <div className="share-head">
                    <strong>Your run</strong>
                    <span className="faint small">{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                </div>
                <div className="pace" role="img" aria-label={`Pace through the game: ${pace.join(', ')}`}>
                    {pace.map((p, i) => (
                        <i key={i} className={`pace-${p}`} style={{ '--i': i } as React.CSSProperties} title={PACE_LABEL[p]} />
                    ))}
                </div>
                <div className="pace-legend" aria-hidden>
                    {LEGEND.map((p) => (
                        <span key={p}>
                            <i className={`pace-${p}`} style={{ background: `var(--${p === 'fast' ? 'good' : p === 'steady' ? 'warn' : 'bad'})` }} />
                            {PACE_LABEL[p]}
                        </span>
                    ))}
                </div>
                {byOp.length > 0 && (
                    <div className="share-ops">
                        {byOp.map((o) => (
                            <span key={o.op}>
                                {OP_SYMBOL[o.op]} <b>{o.count}</b>
                            </span>
                        ))}
                        {score > 0 && (
                            <span>
                                avg <b>{(times[score - 1] / score / 1000).toFixed(1)}s</b>
                            </span>
                        )}
                    </div>
                )}
                <div className="share-actions" style={canShare ? undefined : { gridTemplateColumns: '1fr' }}>
                    <button type="button" className={copied === 'copied' ? 'primary copied' : 'primary'} onClick={onCopy} disabled={!text}>
                        {copied === 'copied' ? '✓ Copied' : copied === 'failed' ? 'Copy failed' : 'Copy result'}
                    </button>
                    {canShare && (
                        <button type="button" className="secondary" onClick={onShare}>
                            Share…
                        </button>
                    )}
                </div>
            </div>

            <div className="results-actions">
                <button type="button" className="secondary" onClick={onAgain}>
                    Play again <kbd>Enter</kbd>
                </button>
                <button type="button" className="secondary" onClick={onSettings}>
                    Change settings
                </button>
            </div>

            {solved.length > 0 && (
                <div className="results-grid">
                    <div className="card">
                        <h3>Average time</h3>
                        <ul className="bars op-bars">
                            {byOp.map((o) => (
                                <li key={o.op} title={`${OP_LABEL[o.op]}: ${o.count} solved`}>
                                    <span className="op-symbol">{OP_SYMBOL[o.op]}</span>
                                    <span className="meter">
                                        <span style={{ width: `${(o.avgMs / slowestAvg) * 100}%` }} />
                                    </span>
                                    <span className="num">{secs(o.avgMs)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="card">
                        <h3>Slowest</h3>
                        <ul className="bars">
                            {slow.map((s, i) => (
                                <li key={i}>
                                    <span className="num">
                                        {s.text} = {s.answer}
                                    </span>
                                    <span />
                                    <span className="num faint">{secs(s.ms)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
        </section>
    );
}
