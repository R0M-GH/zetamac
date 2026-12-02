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

type Props = {
    config: GameConfig;
    onChange: (config: GameConfig) => void;
    onStart: () => void;
    busy: boolean;
    error: string | null;
    signedIn: boolean;
    best: number | null;
};

const DURATION_LABEL: Record<number, string> = { 30: '30s', 60: '1 min', 120: '2 min', 300: '5 min' };

/** A number box that keeps what you type and reports only whole numbers in range. */
function NumberBox({ value, max, label, onCommit }: { value: number; max: number; label: string; onCommit: (n: number) => void }) {
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);
    return (
        <input
            className="range-input num"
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
            (<NumberBox value={range.min} max={max} label={`${label} from`} onCommit={(min) => onChange({ ...range, min })} />
            <span className="muted">to</span>
            <NumberBox value={range.max} max={max} label={`${label} to`} onCommit={(m) => onChange({ ...range, max: m })} />)
        </span>
    );
}

function opDetail(op: Op, config: GameConfig, set: (c: GameConfig) => void) {
    if (op === 'sub') return <span className="muted">Addition problems in reverse</span>;
    if (op === 'div') return <span className="muted">Multiplication problems in reverse</span>;
    const key = op === 'add' ? 'add' : 'mul';
    const max = op === 'add' ? MAX_ADD_OPERAND : MAX_MUL_OPERAND;
    const pair = config[key];
    return (
        <span className="range-pair">
            <RangeEditor range={pair.a} max={max} label={`${OP_LABEL[op]} first number`} onChange={(a) => set({ ...config, [key]: { ...pair, a } })} />
            <span className="op-symbol">{OP_SYMBOL[op]}</span>
            <RangeEditor range={pair.b} max={max} label={`${OP_LABEL[op]} second number`} onChange={(b) => set({ ...config, [key]: { ...pair, b } })} />
        </span>
    );
}

export function SetupPanel({ config, onChange, onStart, busy, error, signedIn, best }: Props) {
    const valid = configSchema.safeParse(config).success;
    const ranked = isRanked(config);

    function toggle(op: Op) {
        const ops = config.ops.includes(op) ? config.ops.filter((o) => o !== op) : OPS.filter((o) => o === op || config.ops.includes(o));
        onChange({ ...config, ops });
    }

    return (
        <form
            className="card setup"
            onSubmit={(e) => {
                e.preventDefault();
                if (valid && !busy) onStart();
            }}
        >
            <div className="setup-head">
                <div>
                    <h1>Arithmetic sprint</h1>
                    <p className="muted">Solve as many as you can before the clock runs out.</p>
                </div>
                {best !== null && (
                    <div className="best">
                        <span className="muted">Your best</span>
                        <strong className="num">{best}</strong>
                    </div>
                )}
            </div>

            <fieldset className="ops">
                <legend className="sr-only">Operations</legend>
                {OPS.map((op) => (
                    <label key={op} className={config.ops.includes(op) ? 'op-row op-on' : 'op-row'}>
                        <input type="checkbox" checked={config.ops.includes(op)} onChange={() => toggle(op)} />
                        <span className="op-name">{OP_LABEL[op]}</span>
                        <span className="op-detail">{opDetail(op, config, onChange)}</span>
                    </label>
                ))}
            </fieldset>

            <div className="durations" role="radiogroup" aria-label="Duration">
                {DURATIONS.map((d) => (
                    <button
                        key={d}
                        type="button"
                        role="radio"
                        aria-checked={config.durationSec === d}
                        className={config.durationSec === d ? 'seg seg-on' : 'seg'}
                        onClick={() => onChange({ ...config, durationSec: d })}
                    >
                        {DURATION_LABEL[d]}
                    </button>
                ))}
            </div>

            <div className="setup-foot">
                <p className={ranked ? 'badge badge-ranked' : 'badge'}>
                    {ranked ? 'Ranked settings' : 'Practice settings: not on the leaderboard'}
                    {!ranked && (
                        <button type="button" className="link-button" onClick={() => onChange(DEFAULT_CONFIG)}>
                            Use ranked settings
                        </button>
                    )}
                </p>
                <button type="submit" className="primary" disabled={!valid || busy}>
                    {busy ? 'Starting…' : 'Start'}
                </button>
            </div>
            {!valid && <p className="error">Pick at least one operation, and keep each range low to high.</p>}
            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}
            {!signedIn && (
                <p className="guest-note">
                    Playing as a guest. <a href="/api/auth/google">Sign in with Google</a> to save your scores, see your stats and join the leaderboard.
                </p>
            )}
        </form>
    );
}
