import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import Link from 'next/link';
import { SignOutButton } from '@/components/SignOutButton';
import { currentUser } from '@/lib/server/guard';
import './globals.css';

// Self-hosted at build time by next/font: no runtime request to Google.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });

export const metadata: Metadata = {
    metadataBase: new URL(process.env.PUBLIC_ORIGIN ?? 'http://localhost:3000'),
    title: { default: 'Mental Math', template: '%s · Mental Math' },
    description: 'A two-minute arithmetic sprint: addition, subtraction, multiplication and division against the clock. Sign in to track your scores and join the leaderboard.',
    referrer: 'strict-origin-when-cross-origin'
};

export const viewport: Viewport = { themeColor: '#070b18', colorScheme: 'dark' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const user = await currentUser();
    return (
        <html lang="en" className={inter.variable}>
            <body>
                <header className="topbar">
                    <Link href="/" className="brand">
                        <span className="brand-mark" aria-hidden>
                            ∑
                        </span>
                        Mental Math
                    </Link>
                    <nav className="nav" aria-label="Main">
                        <Link href="/">Play</Link>
                        <Link href="/leaderboard">Leaderboard</Link>
                        <Link href="/stats">Stats</Link>
                        {user ? (
                            <>
                                {user.username && <span className="nav-user">{user.username}</span>}
                                <SignOutButton />
                            </>
                        ) : (
                            <a href="/api/auth/google" className="nav-cta">
                                Sign in
                            </a>
                        )}
                    </nav>
                </header>
                <main className="main">{children}</main>
                <footer className="footer">
                    <span>
                        Built by <a href="https://rohanmalla.com">Rohan Malla</a>
                    </span>
                    <span className="muted">
                        If you sign in, we keep only your Google account ID, your username and your games.{' '}
                        <Link href="/privacy">Privacy</Link>
                    </span>
                </footer>
            </body>
        </html>
    );
}
