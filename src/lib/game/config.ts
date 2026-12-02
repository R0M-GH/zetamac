// What a game asks: which operations, the operand ranges, and how long.
// Subtraction and division are addition and multiplication run backwards, so
// they share those ranges (e.g. 57 − 23 comes from 23 + 34).
//
// Only the default settings are ranked: every leaderboard score was played
// under the same rules.
import { z } from 'zod';

export const OPS = ['add', 'sub', 'mul', 'div'] as const;
export type Op = (typeof OPS)[number];

export const OP_SYMBOL: Record<Op, string> = { add: '+', sub: '−', mul: '×', div: '÷' };
export const OP_LABEL: Record<Op, string> = { add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division' };

export const DURATIONS = [30, 60, 120, 300] as const;
export type Duration = (typeof DURATIONS)[number];

export const MAX_ADD_OPERAND = 9999;
export const MAX_MUL_OPERAND = 999;

export type Range = { min: number; max: number };
export type GameConfig = {
    ops: Op[];
    add: { a: Range; b: Range };
    mul: { a: Range; b: Range };
    durationSec: Duration;
};

export const DEFAULT_CONFIG: GameConfig = Object.freeze({
    ops: ['add', 'sub', 'mul', 'div'],
    add: { a: { min: 2, max: 100 }, b: { min: 2, max: 100 } },
    mul: { a: { min: 2, max: 12 }, b: { min: 2, max: 100 } },
    durationSec: 120
}) as GameConfig;

const range = (max: number) =>
    z
        .object({ min: z.number().int().min(1).max(max), max: z.number().int().min(1).max(max) })
        .strict()
        .refine((r) => r.min <= r.max, { message: 'min must not exceed max' });

export const configSchema = z
    .object({
        ops: z.array(z.enum(OPS)).min(1).max(OPS.length),
        add: z.object({ a: range(MAX_ADD_OPERAND), b: range(MAX_ADD_OPERAND) }).strict(),
        mul: z.object({ a: range(MAX_MUL_OPERAND), b: range(MAX_MUL_OPERAND) }).strict(),
        durationSec: z.union(DURATIONS.map((d) => z.literal(d)) as [z.ZodLiteral<30>, z.ZodLiteral<60>, z.ZodLiteral<120>, z.ZodLiteral<300>])
    })
    .strict()
    .transform(normalizeConfig);

/** Ops deduplicated and in canonical order; everything else copied. */
export function normalizeConfig(config: GameConfig): GameConfig {
    return {
        ops: OPS.filter((op) => config.ops.includes(op)),
        add: { a: { ...config.add.a }, b: { ...config.add.b } },
        mul: { a: { ...config.mul.a }, b: { ...config.mul.b } },
        durationSec: config.durationSec
    };
}

/** A stable string for grouping games played under the same settings. */
export function configKey(config: GameConfig): string {
    const c = normalizeConfig(config);
    const r = (x: Range) => `${x.min}-${x.max}`;
    return [c.ops.join(','), `${r(c.add.a)},${r(c.add.b)}`, `${r(c.mul.a)},${r(c.mul.b)}`, String(c.durationSec)].join('|');
}

export const RANKED_KEY = configKey(DEFAULT_CONFIG);

export function isRanked(config: GameConfig): boolean {
    return configKey(config) === RANKED_KEY;
}
