// A seeded random number generator, so the browser and the server draw the
// same problems from the same seed (the server re-derives them to check a run
// and to compute per-problem stats). sfc32: small, fast, 128-bit state.

export type Rng = () => number;

export const SEED_PATTERN = /^[0-9a-f]{32}$/;

/** A fresh 128-bit seed as 32 hex characters. */
export function randomSeed(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Uniform floats in [0, 1), fully determined by the seed. */
export function rngFromSeed(seed: string): Rng {
    if (!SEED_PATTERN.test(seed)) throw new Error('seed must be 32 hex characters');
    let a = parseInt(seed.slice(0, 8), 16) | 0;
    let b = parseInt(seed.slice(8, 16), 16) | 0;
    let c = parseInt(seed.slice(16, 24), 16) | 0;
    let d = parseInt(seed.slice(24, 32), 16) | 0;
    const next = () => {
        const t = (((a + b) | 0) + d) | 0;
        d = (d + 1) | 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        c = (c + t) | 0;
        return (t >>> 0) / 4294967296;
    };
    // Mix the state so similar seeds don't start with similar draws.
    for (let i = 0; i < 15; i++) next();
    return next;
}

/** A uniform integer in [min, max], both inclusive. */
export function randInt(rng: Rng, min: number, max: number): number {
    return min + Math.floor(rng() * (max - min + 1));
}
