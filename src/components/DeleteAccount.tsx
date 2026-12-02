'use client';

import { useState } from 'react';
import { api } from '@/lib/client/api';

export function DeleteAccount() {
    const [armed, setArmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function remove() {
        setBusy(true);
        setError(null);
        try {
            await api('/api/me', { method: 'DELETE' });
            window.location.assign('/');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not delete the account.');
            setBusy(false);
        }
    }

    if (!armed) {
        return (
            <button type="button" className="danger-link" onClick={() => setArmed(true)}>
                Delete my account and games
            </button>
        );
    }
    return (
        <div className="danger-confirm" role="group" aria-label="Confirm account deletion">
            <p>This deletes your username and every game you played. It can&apos;t be undone.</p>
            <div className="row">
                <button type="button" className="danger" onClick={remove} disabled={busy}>
                    {busy ? 'Deleting…' : 'Delete everything'}
                </button>
                <button type="button" className="secondary" onClick={() => setArmed(false)} disabled={busy}>
                    Cancel
                </button>
            </div>
            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
