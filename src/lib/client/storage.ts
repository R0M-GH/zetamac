// Per-browser conveniences: the last settings used, and a guest's best scores.
// Saved games live on the server; this is only for players not signed in.
// Every access is wrapped: storage can be missing or throw (private mode).
'use client';

import { configKey, configSchema, DEFAULT_CONFIG, type GameConfig } from '@/lib/game/config';

const SETTINGS_KEY = 'zetamac.settings.v1';
const GUEST_BESTS_KEY = 'zetamac.guestBests.v1';

function read(key: string): unknown {
    try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

function write(key: string, value: unknown): void {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage full or blocked: settings just won't be remembered.
    }
}

export function loadSettings(): GameConfig {
    const parsed = configSchema.safeParse(read(SETTINGS_KEY));
    return parsed.success ? parsed.data : DEFAULT_CONFIG;
}

export const saveSettings = (config: GameConfig) => write(SETTINGS_KEY, config);

function guestBests(): Record<string, number> {
    const raw = read(GUEST_BESTS_KEY);
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => Number.isInteger(v) && (v as number) >= 0)) as Record<string, number>;
}

export function guestBest(config: GameConfig): number | null {
    return guestBests()[configKey(config)] ?? null;
}

/** Records a guest score; returns the previous best (null if none). */
export function recordGuestScore(config: GameConfig, score: number): number | null {
    const bests = guestBests();
    const key = configKey(config);
    const previous = bests[key] ?? null;
    if (previous === null || score > previous) write(GUEST_BESTS_KEY, { ...bests, [key]: score });
    return previous;
}
