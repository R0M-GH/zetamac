import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DeleteAccount } from '@/components/DeleteAccount';
import { ScoreChart } from '@/components/ScoreChart';
import { UsernameForm } from '@/components/UsernameForm';
import { OP_LABEL, OP_SYMBOL } from '@/lib/game/config';
import { playerStats } from '@/lib/game/stats';
import { recentGames } from '@/lib/server/games';
import { currentUser } from '@/lib/server/guard';

export const metadata: Metadata = { title: 'Your stats', robots: { index: false } };

/** Stats cover a player's newest games, up to this many. */
const GAMES_READ = 500;

const secs = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

function Tile({ label, value }: { label: string; value: string | number }) {
    return (
        <div className="tile">
            <span className="muted">{label}</span>
            <strong className="num">{value}</strong>
        </div>
    );
}

export default async function StatsPage() {
    const user = await currentUser();
    if (!user) {
        return (
            <section className="card prose">
                <h1>Your stats</h1>
                <p>Sign in to save every game and see how you improve: your score over time, which operations slow you down, and the problems that cost you the most.</p>
                <a className="primary" href="/api/auth/google">
                    Sign in with Google
                </a>
            </section>
        );
    }
    if (!user.username) redirect('/welcome');

    const stats = playerStats(await recentGames(user.id, GAMES_READ));
    const slowestAvg = Math.max(1, ...stats.byOp.map((o) => o.avgMs));

    return (
        <div className="stack column">
            <section className="card">
                <h1>Your stats</h1>
                <div className="tiles">
                    <Tile label="Best ranked" value={stats.best ?? '–'} />
                    <Tile label="Avg, last 10" value={stats.recentAverage ?? '–'} />
                    <Tile label="Ranked games" value={stats.rankedGames} />
                    <Tile label="All games" value={stats.games} />
                </div>
            </section>

            <section className="card">
                <h2>Ranked scores</h2>
                {stats.history.length ? <ScoreChart points={stats.history} /> : <p className="muted">Play a game with the ranked settings to start your chart.</p>}
            </section>

            {stats.breakdownGames > 0 && (
                <section className="card">
                    <h2>Where the time goes</h2>
                    <p className="faint small" style={{ marginTop: '0.3rem' }}>
                        From your last {stats.breakdownGames === 1 ? 'game' : `${stats.breakdownGames} games`}, any settings.
                    </p>
                    <div className="results-grid" style={{ marginTop: '1rem' }}>
                        <div>
                            <h3>Average time per problem</h3>
                            <ul className="bars op-bars">
                                {stats.byOp.map((o) => (
                                    <li key={o.op} title={`${OP_LABEL[o.op]}: ${o.count} solved`}>
                                        <span className="op-symbol">{OP_SYMBOL[o.op]}</span>
                                        <span className="meter">
                                            <span style={{ width: `${(o.avgMs / slowestAvg) * 100}%` }} />
                                        </span>
                                        <span className="num">{secs(o.avgMs)}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div>
                            <h3>Slowest problems</h3>
                            <ul className="bars">
                                {stats.slowest.map((s, i) => (
                                    <li key={i}>
                                        <span className="num">
                                            {s.text} = {s.answer}
                                        </span>
                                        <span />
                                        <span className="num faint">{secs(s.ms)}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </section>
            )}

            <section className="card">
                <h2>Account</h2>
                <UsernameForm current={user.username} submitLabel="Change" />
                <DeleteAccount />
            </section>
        </div>
    );
}
