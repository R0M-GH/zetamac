import { redirect } from 'next/navigation';
import { Game } from '@/components/game/Game';
import { rankedBest } from '@/lib/server/games';
import { currentUser } from '@/lib/server/guard';

const SIGNIN_MESSAGES: Record<string, string> = {
    unavailable: 'Sign-in is not set up yet. You can still play as a guest.',
    busy: 'Too many sign-in attempts. Try again in a few minutes.',
    expired: 'That sign-in took too long. Try again.',
    failed: 'Sign-in failed. Try again.'
};

export default async function Home({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
    const user = await currentUser();
    if (user && !user.username) redirect('/welcome');
    const { signin } = await searchParams;
    const notice = signin && Object.hasOwn(SIGNIN_MESSAGES, signin) ? SIGNIN_MESSAGES[signin] : undefined;
    return (
        <>
            {notice && (
                <p className="notice" role="status">
                    {notice}
                </p>
            )}
            <Game signedIn={Boolean(user)} rankedBest={user ? await rankedBest(user.id) : null} />
        </>
    );
}
