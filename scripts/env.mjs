// DATABASE_URL for scripts and tests: the environment first, else .env.local.
import fs from 'node:fs';
import path from 'node:path';

const ENV_FILE = path.join(import.meta.dirname, '..', '.env.local');

/** Reads KEY=value lines (no quotes, no interpolation) from .env.local. */
function readEnvFile() {
    if (!fs.existsSync(ENV_FILE)) return {};
    const out = {};
    for (const line of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
        const m = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
        if (m) out[m[1]] = m[2];
    }
    return out;
}

export function databaseUrl({ required = true } = {}) {
    const url = process.env.DATABASE_URL || readEnvFile().DATABASE_URL;
    if (!url && required) throw new Error('DATABASE_URL is not set (see README.md, "Database")');
    return url || null;
}
