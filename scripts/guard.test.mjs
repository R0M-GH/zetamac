// npm test: nothing ships unguarded. Every API handler calls guard() first
// (which enforces the CSRF check on every state change), the routes that
// write a player's data require a session, and saving a game requires a
// username.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const APP = path.join(import.meta.dirname, '..', 'src', 'app');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function walk(dir) {
    return readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name);
        return statSync(full).isDirectory() ? walk(full) : [full];
    });
}

const routes = walk(APP)
    .map((f) => path.relative(APP, f).split(path.sep).join('/'))
    .filter((f) => f.endsWith('/route.ts'));

function handlerStart(src, method) {
    const at = src.search(new RegExp(`export async function ${method}\\b`));
    return at < 0 ? null : src.slice(at).split('\n').slice(1, 3).join('\n');
}

test('every API handler calls guard(req) before anything else', () => {
    assert.ok(routes.length >= 7, `found only ${routes.length} routes`);
    for (const route of routes) {
        const src = readFileSync(path.join(APP, route), 'utf8');
        const handlers = METHODS.filter((m) => handlerStart(src, m));
        assert.ok(handlers.length, `${route} exports no handlers`);
        for (const m of handlers) assert.match(handlerStart(src, m), /await guard\(req/, `${route} ${m} must start with guard(req)`);
    }
});

test('account routes need a session; game routes need a username', () => {
    const me = readFileSync(path.join(APP, 'api/me/route.ts'), 'utf8');
    for (const m of ['PATCH', 'DELETE']) assert.match(handlerStart(me, m), /guard\(req, \{ signedIn: true \}\)/, `me ${m}`);
    for (const route of ['api/games/route.ts', 'api/games/[id]/route.ts']) {
        const src = readFileSync(path.join(APP, route), 'utf8');
        assert.match(handlerStart(src, 'POST'), /guard\(req, \{ signedIn: true, username: true \}\)/, route);
    }
});

test('guard() refuses state changes without the CSRF check', () => {
    const src = readFileSync(path.join(import.meta.dirname, '..', 'src', 'lib', 'server', 'guard.ts'), 'utf8');
    assert.match(src, /if \(!SAFE_METHODS\.has\(req\.method\) && !isSameOriginRequest\(req\)\) return fail\(403/);
});

test('only GET routes are reachable without the CSRF header, and they change nothing but sign-in', () => {
    const getOnly = routes.filter((r) => {
        const src = readFileSync(path.join(APP, r), 'utf8');
        return handlerStart(src, 'GET') && !METHODS.filter((m) => m !== 'GET').some((m) => handlerStart(src, m));
    });
    assert.deepEqual(getOnly.sort(), ['api/auth/google/callback/route.ts', 'api/auth/google/route.ts']);
});

test('dev sign-in only works under next dev with the flag, on localhost', () => {
    const src = readFileSync(path.join(APP, 'api/auth/dev/route.ts'), 'utf8');
    assert.match(src, /process\.env\.NODE_ENV === 'development' && process\.env\.ZETAMAC_DEV_LOGIN === '1' && LOCAL_HOST\.test/);
    assert.match(handlerStart(src, 'POST') + src, /if \(!devLoginAllowed\(req\)\) return fail\(404/);
});

test('server modules never reach the browser bundle', () => {
    const dir = path.join(import.meta.dirname, '..', 'src', 'lib', 'server');
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts') && n !== 'http.ts')) {
        assert.match(readFileSync(path.join(dir, f), 'utf8'), /^import 'server-only';/m, f);
    }
});
