// "Sign in with Google": OpenID Connect authorization code flow with PKCE,
// state and nonce (openid-client does the protocol and checks the ID token).
// We ask only for `openid`, so Google tells us nothing but a stable account
// id (`sub`): no email, no name, no photo.
//
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET  the OAuth client (Google Cloud console)
//   PUBLIC_ORIGIN                           e.g. https://zetamac.rohanmalla.com
import 'server-only';
import * as oidc from 'openid-client';
import { cookieOptions } from './session';

const GOOGLE = new URL('https://accounts.google.com');
const PROD = process.env.NODE_ENV === 'production';
export const OAUTH_COOKIE = PROD ? '__Host-zetamac_oauth' : 'zetamac_oauth';
const OAUTH_COOKIE_SECONDS = 10 * 60;
const CHECK_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type Checks = { state: string; verifier: string; nonce: string };

export function googleEnabled(): boolean {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Where Google sends players back. Fixed by config, never taken from the request's Host. */
export function publicOrigin(): string {
    const origin = process.env.PUBLIC_ORIGIN;
    if (origin) return new URL(origin).origin;
    if (PROD) throw new Error('PUBLIC_ORIGIN is not set');
    return 'http://localhost:3000';
}

export const redirectUri = () => `${publicOrigin()}/api/auth/google/callback`;

let config: Promise<oidc.Configuration> | null = null;

function googleConfig(): Promise<oidc.Configuration> {
    config ??= oidc.discovery(GOOGLE, process.env.GOOGLE_CLIENT_ID ?? '', process.env.GOOGLE_CLIENT_SECRET ?? '').catch((err) => {
        config = null; // retry discovery next time instead of caching the failure
        throw err;
    });
    return config;
}

export async function startGoogleSignIn(): Promise<{ url: URL; checks: Checks }> {
    const checks: Checks = { state: oidc.randomState(), verifier: oidc.randomPKCECodeVerifier(), nonce: oidc.randomNonce() };
    const url = oidc.buildAuthorizationUrl(await googleConfig(), {
        redirect_uri: redirectUri(),
        scope: 'openid',
        code_challenge: await oidc.calculatePKCECodeChallenge(checks.verifier),
        code_challenge_method: 'S256',
        state: checks.state,
        nonce: checks.nonce,
        prompt: 'select_account'
    });
    return { url, checks };
}

/** Exchanges the code Google sent back; returns the account's `sub`. Throws on any mismatch. */
export async function finishGoogleSignIn(search: string, checks: Checks): Promise<string> {
    // Rebuilt from PUBLIC_ORIGIN so it matches the registered redirect URI exactly.
    const current = new URL(`${redirectUri()}${search}`);
    const tokens = await oidc.authorizationCodeGrant(await googleConfig(), current, {
        pkceCodeVerifier: checks.verifier,
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        idTokenExpected: true
    });
    const sub = tokens.claims()?.sub;
    if (!sub) throw new Error('Google returned no account id');
    return sub;
}

export function encodeChecks(checks: Checks): string {
    return [checks.state, checks.verifier, checks.nonce].join('.');
}

export function decodeChecks(value: string | undefined): Checks | null {
    const parts = value?.split('.') ?? [];
    if (parts.length !== 3 || !parts.every((p) => CHECK_PATTERN.test(p))) return null;
    const [state, verifier, nonce] = parts;
    return { state, verifier, nonce };
}

export const oauthCookieOptions = () => cookieOptions({ maxAge: OAUTH_COOKIE_SECONDS });
