'use client';

// Setup → play → results. Signed-in players' games start and finish on the
// server (it picks the seed and checks the run); guests play with a local
// seed and keep their best on this device.
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { guestBest, loadSettings, recordGuestScore, saveSettings } from '@/lib/client/storage';
import { DEFAULT_CONFIG, isRanked, type GameConfig } from '@/lib/game/config';
import { randomSeed } from '@/lib/game/rng';
import { PlayScreen } from './PlayScreen';
import { Results, type SaveState } from './Results';
import { SetupPanel } from './SetupPanel';
import { TopThisWeek, type TopRow } from './TopThisWeek';

type Run = { seed: string; config: GameConfig; durationMs: number; gameId: string | null; key: number };
type Phase = { kind: 'setup' } | { kind: 'playing'; run: Run } | { kind: 'done'; run: Run; times: number[]; save: SaveState };

type StartedGame = { id: string; seed: string; config: GameConfig; durationMs: number };
type FinishedGame = { score: number; ranked: boolean; best: number; previousBest: number | null; rank: number | null };

type Props = { signedIn: boolean; rankedBest: number | null; top: TopRow[] };

export function Game({ signedIn, rankedBest, top }: Props) {
    const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
    const [phase, setPhase] = useState<Phase>({ kind: 'setup' });
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [best, setBest] = useState<number | null>(signedIn ? rankedBest : null);

    // Settings and a guest's best come from this browser's storage after mount.
    useEffect(() => {
        const saved = loadSettings();
        setConfig(saved);
        setBest(signedIn ? (isRanked(saved) ? rankedBest : null) : guestBest(saved));
    }, [signedIn, rankedBest]);

    const changeConfig = useCallback(
        (next: GameConfig) => {
            setConfig(next);
            saveSettings(next);
            if (!signedIn) setBest(guestBest(next));
            else setBest(isRanked(next) ? rankedBest : null);
        },
        [signedIn, rankedBest]
    );

    const start = useCallback(async () => {
        setError(null);
        if (!signedIn) {
            setPhase({ kind: 'playing', run: { seed: randomSeed(), config, durationMs: config.durationSec * 1000, gameId: null, key: Date.now() } });
            return;
        }
        setStarting(true);
        try {
            const game = await api<StartedGame>('/api/games', { method: 'POST', body: { config } });
            setPhase({ kind: 'playing', run: { seed: game.seed, config: game.config, durationMs: game.durationMs, gameId: game.id, key: Date.now() } });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not start the game.');
            setPhase({ kind: 'setup' });
        } finally {
            setStarting(false);
        }
    }, [signedIn, config]);

    const finish = useCallback(
        async (run: Run, times: number[]) => {
            if (!run.gameId) {
                const previousBest = recordGuestScore(run.config, times.length);
                setBest(Math.max(previousBest ?? 0, times.length));
                setPhase({ kind: 'done', run, times, save: { status: 'guest', previousBest } });
                return;
            }
            setPhase({ kind: 'done', run, times, save: { status: 'saving' } });
            try {
                const saved = await api<FinishedGame>(`/api/games/${run.gameId}`, { method: 'POST', body: { times } });
                if (saved.ranked) setBest(saved.best);
                setPhase({ kind: 'done', run, times, save: { status: 'saved', ...saved } });
            } catch (err) {
                const message = err instanceof Error ? err.message : 'Could not save the game.';
                setPhase({ kind: 'done', run, times, save: { status: 'error', message } });
            }
        },
        []
    );

    if (phase.kind === 'playing') {
        const { run } = phase;
        return (
            <PlayScreen
                key={run.key}
                seed={run.seed}
                config={run.config}
                durationMs={run.durationMs}
                onFinish={(times) => finish(run, times)}
                onQuit={() => setPhase({ kind: 'setup' })}
            />
        );
    }

    if (phase.kind === 'done') {
        return (
            <Results
                seed={phase.run.seed}
                config={phase.run.config}
                times={phase.times}
                save={phase.save}
                onAgain={start}
                onSettings={() => setPhase({ kind: 'setup' })}
            />
        );
    }

    return (
        <>
            <SetupPanel config={config} onChange={changeConfig} onStart={start} busy={starting} error={error} signedIn={signedIn} best={best} />
            <TopThisWeek rows={top} />
        </>
    );
}
