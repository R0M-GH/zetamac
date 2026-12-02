'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
    { href: '/', label: 'Play' },
    { href: '/leaderboard', label: 'Leaderboard' },
    { href: '/stats', label: 'Stats' }
];

export function NavLinks() {
    const path = usePathname();
    return (
        <>
            {LINKS.map((l) => {
                const active = l.href === '/' ? path === '/' : path.startsWith(l.href);
                return (
                    <Link key={l.href} href={l.href} className={active ? 'nav-link nav-link-on' : 'nav-link'} aria-current={active ? 'page' : undefined}>
                        {l.label}
                    </Link>
                );
            })}
        </>
    );
}
