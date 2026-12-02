// The problem sequence for a seed and settings. Pure and deterministic: the
// browser plays it and the server replays it to attribute each answer time.
import { OP_SYMBOL, type GameConfig, type Op, type Range } from './config';
import { randInt, rngFromSeed, type Rng } from './rng';

export type Problem = { op: Op; text: string; answer: number };

/** Redraws allowed to avoid a repeat; only a one-problem range runs out. */
const MAX_REDRAWS = 50;

const draw = (rng: Rng, r: Range) => randInt(rng, r.min, r.max);

function build(op: Op, x: number, y: number): Problem {
    const s = OP_SYMBOL[op];
    switch (op) {
        case 'add':
            return { op, text: `${x} ${s} ${y}`, answer: x + y };
        case 'sub':
            return { op, text: `${x + y} ${s} ${x}`, answer: y };
        case 'mul':
            return { op, text: `${x} ${s} ${y}`, answer: x * y };
        case 'div':
            return { op, text: `${x * y} ${s} ${x}`, answer: y };
    }
}

function makeProblem(rng: Rng, config: GameConfig): Problem {
    const op = config.ops[randInt(rng, 0, config.ops.length - 1)];
    const ranges = op === 'add' || op === 'sub' ? config.add : config.mul;
    return build(op, draw(rng, ranges.a), draw(rng, ranges.b));
}

/** An endless generator of problems; never the same problem twice in a row (when the ranges allow another). */
export function problemStream(seed: string, config: GameConfig): () => Problem {
    const rng = rngFromSeed(seed);
    let last: string | null = null;
    return () => {
        let p = makeProblem(rng, config);
        for (let tries = 0; p.text === last && tries < MAX_REDRAWS; tries++) p = makeProblem(rng, config);
        last = p.text;
        return p;
    };
}

/** The first `n` problems of a game. */
export function problemsFor(seed: string, config: GameConfig, n: number): Problem[] {
    const next = problemStream(seed, config);
    return Array.from({ length: n }, next);
}
