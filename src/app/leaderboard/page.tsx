import type { Metadata } from 'next';
import Link from 'next/link';
import { DEFAULT_CONFIG } from '@/lib/game/config';
import { cachedLeaderboard, type BoardRange } from '@/lib/server/games';
import { currentUser } from '@/lib/server/guard';

export const metadata: Metadata = { title: 'Leaderboard' };

const c = DEFAULT_CONFIG;
const RULES = `+ − × ÷ · ${c.add.a.min}–${c.add.a.max} plus ${c.add.b.min}–${c.add.b.max} · ${c.mul.a.min}–${c.mul.a.max} times ${c.mul.b.min}–${c.mul.b.max} · ${c.durationSec / 60} minutes`;

const fmtDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
    const { range: raw } = await searchParams;
    const range: BoardRange = raw === 'all' ? 'all' : 'week';
    const [rows, user] = await Promise.all([cachedLeaderboard(range), currentUser()]);

    return (
        <section className="card column">
            <div className="board-head">
                <div>
                    <h1>Leaderboard</h1>
                    <p className="muted small">Best ranked score per player · {RULES}</p>
                </div>
                <nav className="segs" aria-label="Time range">
                    <Link href="/leaderboard?range=week" className={range === 'week' ? 'seg seg-on' : 'seg'} aria-current={range === 'week' ? 'page' : undefined}>
                        This week
                    </Link>
                    <Link href="/leaderboard?range=all" className={range === 'all' ? 'seg seg-on' : 'seg'} aria-current={range === 'all' ? 'page' : undefined}>
                        All time
                    </Link>
                </nav>
            </div>
            {rows.length === 0 ? (
                <div className="empty">
                    <p>No ranked games {range === 'week' ? 'this week' : 'yet'}.</p>
                    <Link href="/" className="primary">
                        Be the first
                    </Link>
                </div>
            ) : (
                <table className="board">
                    <thead>
                        <tr>
                            <th scope="col">Rank</th>
                            <th scope="col">Player</th>
                            <th scope="col" className="right">
                                Score
                            </th>
                            <th scope="col" className="right hide-narrow">
                                Date
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r) => {
                            const me = user?.username === r.username;
                            return (
                                <tr key={r.username} className={me ? 'me' : undefined}>
                                    <td>
                                        <span className={r.rank <= 3 ? `rank rank-${r.rank}` : 'rank'}>{r.rank}</span>
                                    </td>
                                    <td>
                                        {r.username}
                                        {me && <span className="chip chip-accent you">you</span>}
                                    </td>
                                    <td className="num right score-cell">{r.score}</td>
                                    <td className="right hide-narrow faint small">{fmtDate(r.finishedAt)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            )}
        </section>
    );
}
