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
        <section className="card">
            <div className="board-head">
                <div>
                    <h1>Leaderboard</h1>
                    <p className="muted small">Best score per player under the ranked settings: {RULES}. Updates within a minute.</p>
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
                <p className="muted">
                    No ranked games {range === 'week' ? 'this week' : 'yet'}. <Link href="/">Be the first.</Link>
                </p>
            ) : (
                <table className="board">
                    <thead>
                        <tr>
                            <th scope="col">#</th>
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
                        {rows.map((r) => (
                            <tr key={r.username} className={user?.username === r.username ? 'me' : undefined}>
                                <td className="num">{r.rank}</td>
                                <td>{r.username}</td>
                                <td className="num right">{r.score}</td>
                                <td className="right hide-narrow muted">{fmtDate(r.finishedAt)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </section>
    );
}
