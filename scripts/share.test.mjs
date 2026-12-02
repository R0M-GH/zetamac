// npm test: the "copy result" text and its pace row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG } from '../src/lib/game/config.ts';
import { clock, paceRow, PACE_SLICES, shareText } from '../src/lib/game/share.ts';

const TWO_MIN = 120_000;

test('clock formats seconds as m:ss', () => {
    assert.equal(clock(30), '0:30');
    assert.equal(clock(120), '2:00');
    assert.equal(clock(59.2), '1:00');
    assert.equal(clock(-3), '0:00');
});

test('the pace row has one square per slice, judged by seconds per answer', () => {
    // 10 s slices in a two-minute game: 6 answers = 1.7 s each (fast), 4 = 2.5 s (steady), 2 = 5 s (slow).
    const times = [
        ...Array.from({ length: 6 }, (_, i) => 1000 + i * 1500),
        ...Array.from({ length: 4 }, (_, i) => 11_000 + i * 2000),
        ...Array.from({ length: 2 }, (_, i) => 21_000 + i * 4000)
    ];
    const row = paceRow(times, TWO_MIN);
    assert.equal(row.length, PACE_SLICES);
    assert.deepEqual(row.slice(0, 4), ['fast', 'steady', 'slow', 'none']);
});

test('an answer on the final millisecond lands in the last slice', () => {
    const row = paceRow([TWO_MIN], TWO_MIN);
    assert.equal(row.at(-1), 'slow');
    assert.equal(row.filter((p) => p !== 'none').length, 1);
});

test('the share text says the score, settings, pace, operations and site', () => {
    const times = Array.from({ length: 48 }, (_, i) => (i + 1) * 2500);
    const text = shareText({
        config: DEFAULT_CONFIG,
        times,
        counts: { add: 14, sub: 12, mul: 12, div: 10 },
        date: new Date(2026, 11, 2),
        host: 'zetamac.rohanmalla.com',
        newBest: true,
        rank: 3
    });
    const lines = text.split('\n');
    assert.equal(lines[0], 'Mental Math · Dec 2');
    assert.equal(lines[1], '48 in 2:00 · ranked · 🏆 new best · #3 all-time');
    assert.equal([...lines[2]].length, PACE_SLICES);
    assert.equal(lines[3], '+14 −12 ×12 ÷10 · 2.5s avg');
    assert.equal(lines[4], 'zetamac.rohanmalla.com');
});

test('practice games list only their operations, and a blank game has no average', () => {
    const text = shareText({
        config: { ...DEFAULT_CONFIG, ops: ['mul'], durationSec: 30 },
        times: [],
        counts: {},
        date: new Date(2026, 0, 5),
        host: 'example.com'
    });
    const lines = text.split('\n');
    assert.equal(lines[1], '0 in 0:30 · practice');
    assert.equal(lines[2], '⬛'.repeat(PACE_SLICES));
    assert.equal(lines[3], '×0');
});
