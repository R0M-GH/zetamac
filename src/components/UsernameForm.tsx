'use client';

import { useState } from 'react';
import { api } from '@/lib/client/api';

type Props = { current: string | null; submitLabel: string; redirectTo?: string };

export function UsernameForm({ current, submitLabel, redirectTo }: Props) {
    const [name, setName] = useState(current ?? '');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
            const res = await api<{ username: string }>('/api/me', { method: 'PATCH', body: { username: name } });
            if (redirectTo) {
                window.location.assign(redirectTo);
                return;
            }
            setName(res.username);
            setMessage({ kind: 'ok', text: 'Saved.' });
        } catch (err) {
            setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save.' });
        } finally {
            setBusy(false);
        }
    }

    return (
        <form className="username-form" onSubmit={submit}>
            <label htmlFor="username">Username</label>
            <div className="username-row">
                <input
                    id="username"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={3}
                    maxLength={20}
                    pattern="[A-Za-z0-9_]{3,20}"
                    autoComplete="nickname"
                    spellCheck={false}
                    required
                    aria-describedby="username-help"
                />
                <button type="submit" className="primary" disabled={busy || name.trim() === current}>
                    {busy ? 'Saving…' : submitLabel}
                </button>
            </div>
            <p id="username-help" className="muted small">
                3 to 20 letters, digits or underscores. Shown on the leaderboard.
            </p>
            {message && (
                <p className={message.kind === 'error' ? 'error' : 'muted'} role={message.kind === 'error' ? 'alert' : 'status'}>
                    {message.text}
                </p>
            )}
        </form>
    );
}
