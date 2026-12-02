'use client';

// One timed run. Answers are accepted the moment the typed number is right
// (no Enter). Problems come from the seed by index, so a re-render (or React's
// dev double-invoke) never skips one and the server can replay the sequence.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameConfig } from '@/lib/game/config';
import { problemStream, type Problem } from '@/lib/game/problems';
import { MIN_GAP_MS } from '@/lib/game/run';
import { clock } from '@/lib/game/share';

type Props = {
    seed: string;
    config: GameConfig;
    durationMs: number;
    onFinish: (times: number[]) => void;
    onQuit: () => void;
};

const TICK_MS = 100;
const MAX_DIGITS = 7;
/** The clock turns red for the last ten seconds. */
const LOW_TIME_MS = 10_000;

function useProblems(seed: string, config: GameConfig): (i: number) => Problem {
    const cache = useRef<{ next: () => Problem; list: Problem[] } | null>(null);
    if (!cache.current) cache.current = { next: problemStream(seed, config), list: [] };
    return useCallback((i: number) => {
        const c = cache.current!;
        while (c.list.length <= i) c.list.push(c.next());
        return c.list[i];
    }, []);
}

export function PlayScreen({ seed, config, durationMs, onFinish, onQuit }: Props) {
    const problemAt = useProblems(seed, config);
    const [index, setIndex] = useState(0);
    const [value, setValue] = useState('');
    const [remainingMs, setRemainingMs] = useState(durationMs);
    const startRef = useRef(0);
    const timesRef = useRef<number[]>([]);
    const doneRef = useRef(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const finish = useCallback(() => {
        if (doneRef.current) return;
        doneRef.current = true;
        onFinish([...timesRef.current]);
    }, [onFinish]);

    useEffect(() => {
        startRef.current = performance.now();
        doneRef.current = false;
        inputRef.current?.focus();
        const id = window.setInterval(() => {
            const left = durationMs - (performance.now() - startRef.current);
            setRemainingMs(Math.max(0, left));
            if (left <= 0) finish();
        }, TICK_MS);
        return () => window.clearInterval(id);
    }, [durationMs, finish]);

    const problem = problemAt(index);

    function onChange(e: React.ChangeEvent<HTMLInputElement>) {
        if (doneRef.current) return;
        const digits = e.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS);
        if (digits === '' || Number(digits) !== problem.answer) {
            setValue(digits);
            return;
        }
        const elapsed = Math.round(performance.now() - startRef.current);
        const last = timesRef.current.at(-1) ?? 0;
        // A run the server would refuse helps no one: space answers by at least MIN_GAP_MS.
        const at = Math.max(elapsed, last + MIN_GAP_MS);
        if (at > durationMs) {
            finish();
            return;
        }
        timesRef.current = [...timesRef.current, at];
        setIndex((i) => i + 1);
        setValue('');
    }

    function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Escape') onQuit();
    }

    const low = remainingMs <= LOW_TIME_MS;
    const progress = remainingMs / durationMs;

    return (
        <section className="play" aria-label="Game">
            <div className="play-bar">
                <div className="play-stat">
                    <span>Score</span>
                    <strong key={index} className={index ? 'pop' : undefined}>
                        {index}
                    </strong>
                </div>
                <div className={low ? 'play-stat play-stat-right clock-low' : 'play-stat play-stat-right'} aria-live="off">
                    <span>Time</span>
                    <strong>{clock(remainingMs / 1000)}</strong>
                </div>
            </div>
            <div className={low ? 'progress progress-low' : 'progress'} aria-hidden>
                <div className="progress-fill" style={{ transform: `scaleX(${progress})` }} />
            </div>
            <div className="stage">
                <p key={index} className="problem" aria-live="polite">
                    {problem.text} <span className="eq">=</span>
                </p>
                <input
                    ref={inputRef}
                    className="answer"
                    value={value}
                    onChange={onChange}
                    onKeyDown={onKeyDown}
                    onBlur={() => !doneRef.current && inputRef.current?.focus()}
                    inputMode="numeric"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-label={`Answer to ${problem.text}`}
                />
                <p className="hint">
                    Answers go through on their own<span className="keys-only"> · <kbd>Esc</kbd> to quit</span>
                </p>
            </div>
        </section>
    );
}
