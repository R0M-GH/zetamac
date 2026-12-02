import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { UsernameForm } from '@/components/UsernameForm';
import { currentUser } from '@/lib/server/guard';

export const metadata: Metadata = { title: 'Pick a username', robots: { index: false } };

export default async function WelcomePage() {
    const user = await currentUser();
    if (!user) redirect('/');
    if (user.username) redirect('/');
    return (
        <section className="card prose">
            <h1>Pick a username</h1>
            <p className="muted">It&apos;s the only thing other players see. Your Google name and email are never stored.</p>
            <UsernameForm current={null} submitLabel="Continue" redirectTo="/" />
        </section>
    );
}
