# zetamac.rohanmalla.com

A public mental-math drill: add, subtract, multiply and divide against the
clock. Anyone can play as a guest. Signing in with Google saves every game,
unlocks your stats, and puts your best ranked score on the leaderboard.

| URL | What |
| --- | --- |
| `/` | Settings, the game, and the results breakdown |
| `/leaderboard` | Best ranked score per player, this week or all time |
| `/stats` | Your score history, time per operation, slowest problems, account |
| `/welcome` | Pick a username (once, after the first sign-in) |

## How a game works

- Problems come from a seeded RNG (`src/lib/game/rng.ts`, sfc32), so the
  browser and the server see the same sequence for the same seed.
  Subtraction and division are addition and multiplication run backwards.
- **Ranked** means the default settings: all four operations, 2–100 plus
  2–100, 2–12 times 2–100, two minutes. Any other settings are practice:
  saved and counted in your stats, but never on the leaderboard.
- **Guests** play with a local seed; their best per setting stays in
  `localStorage`.
- **Signed in**: `POST /api/games` makes the server pick the seed and note the
  start time. When the clock runs out, the browser sends only the times
  answers landed (`POST /api/games/<id>`). The server replays the seed and
  refuses runs no person could play (`src/lib/game/run.ts`): handed in early
  or more than 2 minutes late, answers under 250 ms apart, an average pace
  under 500 ms per answer (240 in two minutes, far past the best human
  scores), or answers after the clock. A game finishes once; a refused run is deleted. This can't stop a
  bot that reads the screen, so the leaderboard is for fun.

## Sign-in and privacy

- Google OpenID Connect with PKCE, state and nonce (`openid-client`). The only
  scope is `openid`, so all we get is Google's account id (`sub`): no email,
  no name, no photo. Players choose a username, and that's all anyone sees.
- Sessions: a random token in an HttpOnly `__Host-` cookie, 30 days; only its
  SHA-256 is stored. Sign-out deletes it.
- `/stats` has **Delete my account and games**, which removes the player, their
  sessions and every game (`on delete cascade`).
- Every API handler starts with `guard(req)` (`src/lib/server/guard.ts`):
  state changes need the `x-zetamac: 1` header and a same-origin `Origin`
  (CSRF). `scripts/guard.test.mjs` fails if a route skips it.
- Rate limits are counted in Postgres, so they hold across serverless
  instances: sign-in starts by IP, game starts and hand-ins per player,
  username changes per player.
- Pages run only scripts carrying the request's CSP nonce (`src/proxy.ts`).
- The leaderboard is cached for 30 seconds per server instance.
- Moderation: `update zetamac.users set hidden = true where lower(username) = '...'`
  keeps a player's games but takes them off the leaderboard.

## Local development

No Docker needed. PGlite runs real Postgres 17 in-process:

```bash
npm install
cp .env.example .env.local && chmod 600 .env.local
npm run db:local          # terminal 1: Postgres on 127.0.0.1:5434, data in .pglite/
npm run migrate           # once
npm run dev               # terminal 2: http://localhost:3000
```

Without Google credentials, sign in from the browser console (only under
`next dev` with `ZETAMAC_DEV_LOGIN=1`, and only on localhost):

```js
fetch('/api/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json', 'x-zetamac': '1' }, body: '{"name":"me"}' })
```

```bash
npm test          # game rules, guards, and the repositories against PGlite
npm run typecheck
npm run build
```

## Deploying

Three things to set up once.

### 1. Google OAuth client

In [Google Cloud console](https://console.cloud.google.com/):

1. **APIs & Services → OAuth consent screen**: User type **External**. App
   name "Mental Math", your support email, authorized domain
   `rohanmalla.com`. Add no scopes beyond the defaults (`openid` needs no
   review). Then **Publish app** so it's "In production". While it's in
   "Testing", only the test users you list can sign in.
2. **Credentials → Create credentials → OAuth client ID → Web application**.
   Authorized redirect URIs:
   - `https://zetamac.rohanmalla.com/api/auth/google/callback`
   - `http://localhost:3000/api/auth/google/callback` (local, optional)
3. Keep the client ID and secret for step 3.

### 2. Database (Supabase, can share a project with other apps)

Isolated from anything else in the project: its own role, owning only its own schema. In
Supabase's SQL editor, as `postgres`:

```sql
create role zetamac_app login password '<long random password>';
-- Postgres 16+: postgres may only hand a schema to a role it can SET ROLE to.
-- Keeping the membership also lets the SQL editor read the tables (moderation).
grant zetamac_app to postgres;
create schema zetamac authorization zetamac_app;
-- No query from this app should run long; cap it so a slow one can't hold the shared pooler.
alter role zetamac_app set statement_timeout = '5s';
```

Then from this folder, through the transaction pooler as that role:

```bash
DATABASE_URL='postgres://zetamac_app.<project ref>:<password>@<pooler host>:6543/postgres' npm run migrate
```

### 3. Vercel

New project from this repo (framework: Next.js, root directory left as is).
Environment variables (Production):

| Name | Value |
| --- | --- |
| `DATABASE_URL` | the pooler URL above (port 6543) |
| `GOOGLE_CLIENT_ID` | from step 1 |
| `GOOGLE_CLIENT_SECRET` | from step 1 |
| `PUBLIC_ORIGIN` | `https://zetamac.rohanmalla.com` |

Add the domain `zetamac.rohanmalla.com` to the project, and point a DNS-only
CNAME for `zetamac` at the target Vercel shows.
