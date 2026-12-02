'use client';

import { useEffect, useState } from 'react';
import {
    configSchema,
    DEFAULT_CONFIG,
    DURATIONS,
    isRanked,
    MAX_ADD_OPERAND,
    MAX_MUL_OPERAND,
    OP_LABEL,
    OP_SYMBOL,
    OPS,
    type GameConfig,
    type Op,
    type Range
} from '@/lib/game/config';
import { clock } from '@/lib/game/share';

type Props = {
    config: GameConfig;
    onChange: (config: GameConfig) => void;
    onStart: () => void;
    busy: boolean;
    error: string | null;
    signedIn: boolean;
    best: number | null;
};

/** A number box that keeps what you type and reports only whole numbers in range. */
function NumberBox({ value, max, label, onCommit }: { value: number; max: number; label: string; onCommit: (n: number) => void }) {
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    return (
        <input
            className="range-input"
            inputMode="numeric"
            aria-label={label}
            value={text}
            onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                setText(digits);
                const n = Number(digits);
                if (digits && n >= 1 && n <= max) onCommit(n);
            }}
            onBlur={() => setText(String(value))}
        />
    );
}

function RangeEditor({ range, max, label, onChange }: { range: Range; max: number; label: string; onChange: (r: Range) => void }) {
    return (
        <span className="range">
            <NumberBox value={range.min} max={max} label={`${label} from`} onCommit={(min) => onChange({ ...range, min })} />
            <span>–</span>
            <NumberBox value={range.max} max={max} label={`${label} to`} onCommit={(m) => onChange({ ...range, max: m })} />
        </span>
    );
}

function PairEditor({ op, config, onChange }: { op: 'add' | 'mul'; config: GameConfig; onChange: (c: GameConfig) => void }) {
    const max = op === 'add' ? MAX_ADD_OPERAND : MAX_MUL_OPERAND;
    const pair = config[op];
    const off = op === 'add' ? !config.ops.includes('add') && !config.ops.includes('sub') : !config.ops.includes('mul') && !config.ops.includes('div');
    return (
        <div className="range-row" data-off={off}>
            <span className="muted">{op === 'add' ? 'Addition' : 'Multiplication'}</span>
            <span className="range-pair">
                <RangeEditor range={pair.a} max={max} label={`${OP_LABEL[op]} first number`} onChange={(a) => onChange({ ...config, [op]: { ...pair, a } })} />
                <span className="op-symbol">{OP_SYMBOL[op]}</span>
                <RangeEditor range={pair.b} max={max} label={`${OP_LABEL[op]} second number`} onChange={(b) => onChange({ ...config, [op]: { ...pair, b } })} />
            </span>
        </div>
    );
}

function Chevron() {
    return (
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

export function SetupPanel({ config, onChange, onStart, busy, error, signedIn, best }: Props) {
    const valid = configSchema.safeParse(config).success;
    const ranked = isRanked(config);
    const [rangesOpen, setRangesOpen] = useState(false);

    // Enter starts the game from anywhere on the page that isn't a control.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (e.key !== 'Enter' || (target && target !== document.body)) return;
            e.preventDefault();
            if (valid && !busy) onStart();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [valid, busy, onStart]);

    function toggle(op: Op) {
        const ops = config.ops.includes(op) ? config.ops.filter((o) => o !== op) : OPS.filter((o) => o === op || config.ops.includes(o));
        onChange({ ...config, ops });
    }

    return (
        <form
            className="setup column"
            onSubmit={(e) => {
                e.preventDefault();
                if (valid && !busy) onStart();
            }}
        >
            <div className="hero">
                <div className="row">
                    {ranked ? (
                        <span className="chip chip-ranked chip-dot">Ranked</span>
                    ) : (
                        <>
                            <span className="chip">Practice · not ranked</span>
                            <button type="button" className="link-button" onClick={() => onChange(DEFAULT_CONFIG)}>
                                Use ranked settings
                            </button>
                        </>
                    )}
                    {best !== null && <span className="chip chip-best">Best {best}</span>}
                </div>
                <h1>How fast is your mental math?</h1>
                <p>
                    Solve as many problems as you can in {clock(config.durationSec)}. Each answer goes through the moment it&apos;s right, no Enter
                    needed.
                </p>
            </div>

            <div>
                <div className="toolbar">
                    <div className="toolbar-group" role="group" aria-label="Operations">
                        {OPS.map((op) => (
                            <button
                                key={op}
                                type="button"
                                className="tog tog-op"
                                aria-pressed={config.ops.includes(op)}
                                aria-label={OP_LABEL[op]}
                                title={OP_LABEL[op]}
                                onClick={() => toggle(op)}
                            >
                                {OP_SYMBOL[op]}
                            </button>
                        ))}
                    </div>
                    <span className="toolbar-sep" aria-hidden />
                    <div className="toolbar-group" role="radiogroup" aria-label="Duration">
                        {DURATIONS.map((d) => (
                            <button
                                key={d}
                                type="button"
                                role="radio"
                                aria-checked={config.durationSec === d}
                                className="tog"
                                onClick={() => onChange({ ...config, durationSec: d })}
                            >
                                {clock(d)}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        className="tog tog-text toolbar-end"
                        aria-expanded={rangesOpen}
                        aria-controls="ranges"
                        onClick={() => setRangesOpen((o) => !o)}
                    >
                        Numbers <Chevron />
                    </button>
                </div>
            </div>

            {rangesOpen && (
                <div className="ranges" id="ranges">
                    <PairEditor op="add" config={config} onChange={onChange} />
                    <PairEditor op="mul" config={config} onChange={onChange} />
                    <p className="faint small">Subtraction and division use the same numbers, run backwards.</p>
                </div>
            )}

            <div className="start">
                <button type="submit" className="primary button-lg button-block" disabled={!valid || busy}>
                    {busy ? 'Starting…' : 'Start'} {!busy && <kbd>Enter</kbd>}
                </button>
                {!valid && <p className="error">Pick at least one operation, and keep each range low to high.</p>}
                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}
                {!signedIn && (
                    <p className="guest-note">
                        Playing as a guest. <a href="/api/auth/google">Sign in with Google</a> to save scores and join the leaderboard.
                    </p>
                )}
            </div>
        </form>
    );
}
