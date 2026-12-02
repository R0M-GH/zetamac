// npm test: the game rules shared by the browser and the server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randInt, randomSeed, rngFromSeed, SEED_PATTERN } from '../src/lib/game/rng.ts';
import { configKey, configSchema, DEFAULT_CONFIG, isRanked, normalizeConfig } from '../src/lib/game/config.ts';
import { problemsFor } from '../src/lib/game/problems.ts';
import { checkRun, maxScore, MIN_GAP_MS, slowest, solvedProblems, summarizeByOp } from '../src/lib/game/run.ts';

const SEED = '0123456789abcdef0123456789abcdef';
const MIN = 60_000;

test('the same seed always gives the same draws', () => {
    const a = rngFromSeed(SEED);
    const b = rngFromSeed(SEED);
    for (let i = 0; i < 100; i++) assert.equal(a(), b());
});

test('different seeds diverge', () => {
    const a = rngFromSeed(SEED);
    const b = rngFromSeed('0123456789abcdef0123456789abcdee');
    const same = Array.from({ length: 20 }, () => a() === b()).filter(Boolean).length;
    assert.ok(same < 2);
});

test('a malformed seed is refused', () => {
    assert.throws(() => rngFromSeed('xyz'));
    assert.throws(() => rngFromSeed(SEED.toUpperCase()));
});

test('randomSeed makes 32 hex characters', () => {
    assert.match(randomSeed(), SEED_PATTERN);
    assert.notEqual(randomSeed(), randomSeed());
});

test('randInt stays inside its inclusive range and reaches both ends', () => {
    const rng = rngFromSeed(SEED);
    const seen = new Set();
    for (let i = 0; i < 2000; i++) {
        const n = randInt(rng, 2, 5);
        assert.ok(n >= 2 && n <= 5);
        seen.add(n);
    }
    assert.deepEqual([...seen].sort(), [2, 3, 4, 5]);
});

test('every default problem has an integer answer inside the ranges', () => {
    const problems = problemsFor(SEED, DEFAULT_CONFIG, 2000);
    const ops = new Set(problems.map((p) => p.op));
    assert.deepEqual([...ops].sort(), ['add', 'div', 'mul', 'sub']);
    for (const p of problems) {
        assert.ok(Number.isInteger(p.answer), p.text);
        const [x, , y] = p.text.split(' ').map(Number);
        if (p.op === 'add') assert.ok(x >= 2 && x <= 100 && y >= 2 && y <= 100 && p.answer === x + y);
        if (p.op === 'sub') assert.ok(p.answer >= 2 && p.answer <= 100 && x - y === p.answer);
        if (p.op === 'mul') assert.ok(x >= 2 && x <= 12 && y >= 2 && y <= 100 && p.answer === x * y);
        if (p.op === 'div') assert.ok(y >= 2 && y <= 12 && x / y === p.answer && p.answer <= 100);
    }
});

test('no problem repeats back to back', () => {
    const problems = problemsFor(SEED, { ...DEFAULT_CONFIG, ops: ['mul'], mul: { a: { min: 2, max: 3 }, b: { min: 2, max: 3 } } }, 500);
    for (let i = 1; i < problems.length; i++) assert.notEqual(problems[i].text, problems[i - 1].text);
});

test('only the default settings are ranked, whatever the op order', () => {
    assert.ok(isRanked(DEFAULT_CONFIG));
    assert.ok(isRanked({ ...DEFAULT_CONFIG, ops: ['div', 'mul', 'sub', 'add'] }));
    assert.ok(!isRanked({ ...DEFAULT_CONFIG, durationSec: 60 }));
    assert.ok(!isRanked({ ...DEFAULT_CONFIG, ops: ['add'] }));
    assert.equal(configKey(DEFAULT_CONFIG), 'add,sub,mul,div|2-100,2-100|2-12,2-100|120');
});

test('the config schema normalizes good input and refuses bad input', () => {
    const parsed = configSchema.parse({ ...DEFAULT_CONFIG, ops: ['mul', 'add', 'mul'] });
    assert.deepEqual(parsed.ops, ['add', 'mul']);
    const bad = [
        { ...DEFAULT_CONFIG, ops: [] },
        { ...DEFAULT_CONFIG, ops: ['pow'] },
        { ...DEFAULT_CONFIG, durationSec: 45 },
        { ...DEFAULT_CONFIG, add: { a: { min: 50, max: 10 }, b: DEFAULT_CONFIG.add.b } },
        { ...DEFAULT_CONFIG, mul: { a: { min: 0, max: 10 }, b: DEFAULT_CONFIG.mul.b } },
        { ...DEFAULT_CONFIG, mul: { a: { min: 2, max: 5000 }, b: DEFAULT_CONFIG.mul.b } },
        { ...DEFAULT_CONFIG, extra: true }
    ];
    for (const c of bad) assert.equal(configSchema.safeParse(c).success, false, JSON.stringify(c));
});

test('normalizeConfig returns a copy and leaves its input alone', () => {
    const input = { ...DEFAULT_CONFIG, ops: ['sub', 'add'] };
    const out = normalizeConfig(input);
    assert.deepEqual(input.ops, ['sub', 'add']);
    assert.notEqual(out.add.a, input.add.a);
});

test('checkRun accepts a plausible run and scores it', () => {
    assert.deepEqual(checkRun([800, 1700, 2400], MIN, MIN + 300), { ok: true, score: 3 });
    assert.deepEqual(checkRun([], MIN, MIN), { ok: true, score: 0 });
});

test('checkRun refuses runs nobody could play', () => {
    assert.equal(checkRun([800], MIN, MIN - 5000).ok, false, 'handed in early');
    assert.equal(checkRun([800], MIN, MIN + 10 * MIN).ok, false, 'expired');
    assert.equal(checkRun([800, 800 + MIN_GAP_MS - 1], MIN, MIN).ok, false, 'too fast');
    assert.equal(checkRun([100], MIN, MIN).ok, false, 'first answer too fast');
    assert.equal(checkRun([MIN + 1], MIN, MIN).ok, false, 'after the clock');
    assert.equal(checkRun([800, 700], MIN, MIN).ok, false, 'out of order');
    assert.equal(checkRun([800.5], MIN, MIN).ok, false, 'not an integer');
    const flood = Array.from({ length: maxScore(MIN) + 1 }, (_, i) => (i + 1) * MIN_GAP_MS);
    assert.equal(checkRun(flood, MIN, MIN).ok, false, 'too many');
});

test('the per-problem breakdown matches the sequence and the gaps', () => {
    const solved = solvedProblems(SEED, DEFAULT_CONFIG, [1000, 2500, 3000]);
    const problems = problemsFor(SEED, DEFAULT_CONFIG, 3);
    assert.deepEqual(solved.map((s) => s.text), problems.map((p) => p.text));
    assert.deepEqual(solved.map((s) => s.ms), [1000, 1500, 500]);
    assert.equal(slowest(solved, 1)[0].ms, 1500);
    const byOp = summarizeByOp(solved);
    assert.equal(byOp.reduce((n, o) => n + o.count, 0), 3);
});

test('checkRun refuses a steady pace no person keeps up', () => {
    const tooFast = Array.from({ length: 121 }, (_, i) => (i + 1) * 300);
    assert.equal(checkRun(tooFast, MIN, MIN).ok, false, '121 answers in a minute');
    const fast = Array.from({ length: 120 }, (_, i) => (i + 1) * 300);
    assert.equal(checkRun(fast, MIN, MIN).ok, true, '120 answers in a minute');
});
