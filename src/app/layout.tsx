import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import Link from 'next/link';
import { NavLinks } from '@/components/NavLinks';
import { SignOutButton } from '@/components/SignOutButton';
import { currentUser } from '@/lib/server/guard';
import './globals.css';

// Self-hosted at build time by next/font: no runtime request to Google.
const sans = Geist({ subsets: ['latin'], display: 'swap', variable: '--font-sans' });
const mono = Geist_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono' });

export const metadata: Metadata = {
    metadataBase: new URL(process.env.PUBLIC_ORIGIN ?? 'http://localhost:3000'),
    title: { default: 'Mental Math', template: '%s · Mental Math' },
    description: 'A two-minute arithmetic sprint: addition, subtraction, multiplication and division against the clock. Sign in to track your scores and join the leaderboard.',
    referrer: 'strict-origin-when-cross-origin'
};

export const viewport: Viewport = { themeColor: '#0b0d12', colorScheme: 'dark' };

/** Four operation symbols in a 2×2 grid: the site's mark. */
function Mark() {
    return (
        <span className="mark" aria-hidden>
            <span>+</span>
            <span>−</span>
            <span>×</span>
            <span>÷</span>
        </span>
    );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const user = await currentUser();
    return (
        <html lang="en" className={`${sans.variable} ${mono.variable}`}>
            <body>
                <header className="topbar">
                    <div className="topbar-inner">
                        <Link href="/" className="brand">
                            <Mark />
                            <span>Mental Math</span>
                        </Link>
                        <nav className="nav" aria-label="Main">
                            <NavLinks />
                        </nav>
                        <div className="account">
                            {user ? (
                                <>
                                    {user.username && <span className="account-name">{user.username}</span>}
                                    <SignOutButton />
                                </>
                            ) : (
                                <a href="/api/auth/google" className="button button-quiet button-sm">
                                    Sign in
                                </a>
                            )}
                        </div>
                    </div>
                </header>
                <main className="main">{children}</main>
                <footer className="footer">
                    <span>
                        Built by <a href="https://rohanmalla.com">Rohan Malla</a>
                    </span>
                    <span>
                        Signed-in players: we keep your Google account ID, username and games, nothing else. <Link href="/privacy">Privacy</Link>
                    </span>
                </footer>
            </body>
        </html>
    );
}
