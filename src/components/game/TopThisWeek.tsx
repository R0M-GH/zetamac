import Link from 'next/link';

export type TopRow = { rank: number; username: string; score: number };

/** The week's best few ranked scores, under the Start button. */
export function TopThisWeek({ rows }: { rows: TopRow[] }) {
    if (!rows.length) return null;
    return (
        <section className="top column" aria-label="This week's top scores">
            <div className="top-head">
                <h3>This week&apos;s top</h3>
                <Link href="/leaderboard">Full leaderboard →</Link>
            </div>
            <ol>
                {rows.map((r) => (
                    <li key={r.username}>
                        <span className={r.rank <= 3 ? `rank rank-${r.rank}` : 'rank'}>{r.rank}</span>
                        <span>{r.username}</span>
                        <span className="num">{r.score}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}
