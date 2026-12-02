'use client';

import { useState } from 'react';
import { api } from '@/lib/client/api';

export function SignOutButton() {
    const [busy, setBusy] = useState(false);
    async function signOut() {
        setBusy(true);
        try {
            await api('/api/auth/logout', { method: 'POST' });
        } finally {
            window.location.assign('/');
        }
    }
    return (
        <button type="button" className="button button-quiet button-sm" onClick={signOut} disabled={busy}>
            Sign out
        </button>
    );
}
