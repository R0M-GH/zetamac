// The Postgres connection (server only). DATABASE_URL comes from .env.local
// locally (`npm run db:local`) and the Vercel env in production.
import 'server-only';
import postgres, { type Sql } from 'postgres';

const globalForDb = globalThis as unknown as { zetamacSql?: Sql };

/** A transaction-mode pooler (Supabase's port 6543, PgBouncer) can't keep prepared statements. */
const isTransactionPooler = (url: string) => /:6543\//.test(url) || /[?&]pgbouncer=true\b/.test(url);

const isLocal = (url: string) => /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);

function connect(): Sql {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    return postgres(url, {
        max: process.env.NODE_ENV === 'production' ? 3 : 5,
        idle_timeout: 20,
        connect_timeout: 10,
        prepare: !isTransactionPooler(url),
        // Encrypted in production, whatever the URL says; a local database is plain TCP.
        ssl: process.env.NODE_ENV === 'production' && !isLocal(url) ? 'require' : false,
        onnotice: () => {}
    });
}

/** One pool per server process (and one across dev hot reloads). */
export function db(): Sql {
    globalForDb.zetamacSql ??= connect();
    return globalForDb.zetamacSql;
}

export const hasDatabase = () => Boolean(process.env.DATABASE_URL);

/** Postgres's unique_violation. */
export const isUniqueViolation = (err: unknown) => (err as { code?: string } | null)?.code === '23505';
