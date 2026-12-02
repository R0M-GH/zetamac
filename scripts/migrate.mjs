// npm run migrate: applies db/migrations/*.sql in order, each once, each in
// its own transaction. Reads DATABASE_URL from the environment, falling back
// to .env.local.
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { databaseUrl } from './env.mjs';

const DIR = path.join(import.meta.dirname, '..', 'db', 'migrations');

/** Applies every pending migration through `sql`; returns the files applied. */
export async function migrate(sql) {
    // Postgres checks CREATE on the database even with IF NOT EXISTS, and the
    // hosted app role (zetamac_app) owns its schema but can't make schemas.
    const [schema] = await sql`select 1 from pg_namespace where nspname = 'zetamac'`;
    if (!schema) await sql`create schema zetamac`;
    await sql`create table if not exists zetamac._migrations (
        name text primary key,
        applied_at timestamptz not null default now()
    )`;
    await sql`alter table zetamac._migrations enable row level security`;
    const done = new Set((await sql`select name from zetamac._migrations`).map((r) => r.name));
    const files = fs.readdirSync(DIR).filter((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
    const applied = [];
    for (const file of files) {
        if (done.has(file)) continue;
        const body = fs.readFileSync(path.join(DIR, file), 'utf8');
        await sql.begin(async (tx) => {
            await tx.unsafe(body);
            await tx`insert into zetamac._migrations (name) values (${file})`;
        });
        applied.push(file);
    }
    return applied;
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const sql = postgres(databaseUrl(), { max: 1, onnotice: () => {} });
    try {
        const applied = await migrate(sql);
        for (const f of applied) console.log(`migrate: applied ${f}`);
        console.log(applied.length ? `migrate: ${applied.length} applied` : 'migrate: up to date');
    } catch (err) {
        console.error(`migrate: ${err.message}`);
        process.exitCode = 1;
    } finally {
        await sql.end();
    }
}
