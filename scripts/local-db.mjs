// npm run db:local: a local Postgres for `npm run dev` with no Docker or
// install. PGlite is Postgres 17 compiled to WebAssembly; this serves it on
// 127.0.0.1 only, with its data in .pglite/ (gitignored).
//
// Then put this in .env.local:  DATABASE_URL=postgres://postgres@127.0.0.1:5434/postgres
// and run `npm run migrate` once.
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const PORT = Number(process.env.PGLITE_PORT ?? 5434);
const DATA_DIR = path.join(import.meta.dirname, '..', '.pglite');

const db = await PGlite.create(DATA_DIR);
const server = new PGLiteSocketServer({ db, host: '127.0.0.1', port: PORT, maxConnections: 10 });
await server.start();
console.log(`local Postgres (PGlite) on 127.0.0.1:${PORT}, data in ${DATA_DIR}`);

async function stop() {
    await server.stop();
    await db.close();
    process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
