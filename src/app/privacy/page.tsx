import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy' };

const UPDATED = '2 December 2026';

export default function PrivacyPage() {
    return (
        <article className="card prose policy">
            <h1>Privacy</h1>
            <p className="muted">Last updated {UPDATED}.</p>

            <h2>Playing as a guest</h2>
            <p>
                Guests need no account. Your settings and best scores stay in your own browser (local storage) and are never sent to
                us.
            </p>

            <h2>Signing in with Google</h2>
            <p>
                Sign-in asks Google only for the basic <code>openid</code> permission. Google tells us a number that identifies your
                account, and nothing else: we never receive your name, email address or photo.
            </p>
            <p>When you sign in, we store:</p>
            <ul>
                <li>that Google account number,</li>
                <li>the username you pick, which is the only thing other players see,</li>
                <li>
                    your games: the settings, the problems (as a random seed), your score, when each answer landed, and when you
                    played,
                </li>
                <li>a sign-in session that lasts 30 days. Your browser holds a random token, and we keep only a scrambled copy of it.</li>
            </ul>
            <p>Your username and best ranked score appear on the public leaderboard.</p>

            <h2>Cookies</h2>
            <p>
                Two cookies, both needed for sign-in: a short-lived one while Google sends you back (10 minutes), and your session
                cookie. No ads, no analytics, no tracking cookies.
            </p>

            <h2>Abuse limits</h2>
            <p>
                To stop floods of sign-in attempts, we count them per IP address for 15 minutes. Those counts are deleted about a day
                later. The site runs on Vercel and the database on Supabase, which handle this data on our behalf.
            </p>

            <h2>Deleting your data</h2>
            <p>
                On the <Link href="/stats">Stats</Link> page, <strong>Delete my account and games</strong> removes your account, your
                sessions and every game right away. Signing out ends your session. Nothing is sold or shared with anyone else.
            </p>

            <h2>Contact</h2>
            <p>
                Questions: reach Rohan Malla through <a href="https://rohanmalla.com">rohanmalla.com</a>.
            </p>
        </article>
    );
}
