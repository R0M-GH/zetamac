'use client';

// Ranked scores over time: one series, so no legend (the heading names it).
// 2px line, hairline grid, latest value labeled at the end, crosshair and
// tooltip on hover or arrow keys, and the same numbers as a table below.
import { useMemo, useRef, useState } from 'react';

type Point = { score: number; at: string };

const W = 640;
const H = 220;
const PAD = { top: 16, right: 44, bottom: 24, left: 36 };
const GRID_LINES = 4;

function niceMax(n: number): number {
    if (n <= 10) return 10;
    const step = 10 ** Math.floor(Math.log10(n));
    return Math.ceil(n / step) * step;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function ScoreChart({ points }: { points: Point[] }) {
    const [hover, setHover] = useState<number | null>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const max = niceMax(Math.max(...points.map((p) => p.score)));
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;

    const xy = useMemo(
        () =>
            points.map((p, i) => ({
                x: PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW),
                y: PAD.top + innerH - (p.score / max) * innerH
            })),
        [points, max, innerW, innerH]
    );
    const path = xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
    const last = xy.at(-1)!;

    function onMove(e: React.PointerEvent<SVGSVGElement>) {
        const rect = svgRef.current!.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * W;
        let best = 0;
        for (let i = 1; i < xy.length; i++) if (Math.abs(xy[i].x - x) < Math.abs(xy[best].x - x)) best = i;
        setHover(best);
    }

    function onKey(e: React.KeyboardEvent<SVGSVGElement>) {
        if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? points.length) - 1));
        if (e.key === 'ArrowRight') setHover((h) => Math.min(points.length - 1, (h ?? -1) + 1));
    }

    const h = hover === null ? null : { ...xy[hover], ...points[hover], n: hover + 1 };

    return (
        <div className="chart">
            <svg
                ref={svgRef}
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={`Ranked scores over ${points.length} games, latest ${points.at(-1)!.score}`}
                tabIndex={0}
                onPointerMove={onMove}
                onPointerLeave={() => setHover(null)}
                onKeyDown={onKey}
                onBlur={() => setHover(null)}
            >
                {Array.from({ length: GRID_LINES + 1 }, (_, i) => {
                    const v = (max / GRID_LINES) * i;
                    const y = PAD.top + innerH - (v / max) * innerH;
                    return (
                        <g key={i}>
                            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="chart-grid" />
                            <text x={PAD.left - 8} y={y} className="chart-axis" textAnchor="end" dominantBaseline="middle">
                                {Math.round(v)}
                            </text>
                        </g>
                    );
                })}
                <text x={PAD.left} y={H - 4} className="chart-axis">
                    {fmtDate(points[0].at)}
                </text>
                {points.length > 1 && (
                    <text x={W - PAD.right} y={H - 4} className="chart-axis" textAnchor="end">
                        {fmtDate(points.at(-1)!.at)}
                    </text>
                )}
                <path d={path} className="chart-line" />
                {points.length === 1 && <circle cx={last.x} cy={last.y} r={4} className="chart-dot" />}
                <text x={last.x + 8} y={last.y} className="chart-label" dominantBaseline="middle">
                    {points.at(-1)!.score}
                </text>
                {h && (
                    <g pointerEvents="none">
                        <line x1={h.x} x2={h.x} y1={PAD.top} y2={PAD.top + innerH} className="chart-cross" />
                        <circle cx={h.x} cy={h.y} r={5} className="chart-dot" />
                    </g>
                )}
            </svg>
            {h && (
                <div className="chart-tip" style={{ left: `${(h.x / W) * 100}%`, top: `${(h.y / H) * 100}%` }} role="status">
                    <strong className="num">{h.score}</strong>
                    <span className="muted">
                        Game {h.n} · {fmtDate(h.at)}
                    </span>
                </div>
            )}
            <details className="chart-table">
                <summary>Show as a table</summary>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">Game</th>
                            <th scope="col">Date</th>
                            <th scope="col">Score</th>
                        </tr>
                    </thead>
                    <tbody>
                        {points.map((p, i) => (
                            <tr key={i}>
                                <td className="num">{i + 1}</td>
                                <td>{fmtDate(p.at)}</td>
                                <td className="num">{p.score}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </details>
        </div>
    );
}
