// Players: found by their Google account id, named by a username they pick.
import 'server-only';
import { z } from 'zod';
import { db, isUniqueViolation } from './db';
import type { User } from './session';

const RESERVED = new Set(['admin', 'administrator', 'root', 'system', 'support', 'moderator', 'mod', 'zetamac', 'null', 'undefined', 'anonymous', 'guest']);

export const usernameSchema = z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{3,20}$/, 'Use 3 to 20 letters, digits or underscores.')
    .refine((name) => !RESERVED.has(name.toLowerCase()), 'That name is reserved.');

export async function upsertGoogleUser(sub: string): Promise<User> {
    const [user] = await db()<User[]>`
        insert into zetamac.users (google_sub) values (${sub})
        on conflict (google_sub) do update set google_sub = excluded.google_sub
        returning id, username`;
    return user;
}

export type RenameResult = { ok: true; username: string } | { ok: false; error: string };

export async function setUsername(userId: string, input: unknown): Promise<RenameResult> {
    const parsed = usernameSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid username.' };
    try {
        const [row] = await db()<{ username: string }[]>`
            update zetamac.users set username = ${parsed.data} where id = ${userId} returning username`;
        if (!row) return { ok: false, error: 'Account not found.' };
        return { ok: true, username: row.username };
    } catch (err) {
        if (isUniqueViolation(err)) return { ok: false, error: 'That username is taken.' };
        throw err;
    }
}

/** Deletes the player, their sessions and every game (on delete cascade). */
export async function deleteUser(userId: string): Promise<void> {
    await db()`delete from zetamac.users where id = ${userId}`;
}
