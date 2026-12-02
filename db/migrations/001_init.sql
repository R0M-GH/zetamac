-- zetamac.rohanmalla.com: players, their sign-in sessions, and every game
-- they finish. Its own schema, so it can share a hosted Postgres without
-- touching anything else there.
--
-- What we keep about a player: Google's account id (`sub`, never their
-- email or name), the username they pick, and their games. Deleting the
-- account deletes all of it (on delete cascade).
--
-- Access: only the app's own database role. Row level security is on with no
-- policies, and the Supabase API roles get nothing, so the REST/GraphQL APIs
-- can't read a row even with a leaked anon key.

-- Postgres checks CREATE on the database even with IF NOT EXISTS, and the
-- hosted app role owns its schema but can't make schemas, so only create it
-- when it's missing (scripts/migrate.mjs normally already has).
do $$
begin
    if not exists (select 1 from pg_namespace where nspname = 'zetamac') then
        create schema zetamac;
    end if;
end $$;

create table zetamac.users (
    id          uuid primary key default gen_random_uuid(),
    google_sub  text not null unique check (length(google_sub) between 1 and 255),
    -- null until the player picks one; required before a game is saved
    username    text check (username ~ '^[A-Za-z0-9_]{3,20}$'),
    -- moderation: kept, but off the leaderboard
    hidden      boolean not null default false,
    created_at  timestamptz not null default now()
);

create unique index users_username_key on zetamac.users (lower(username));

-- Only a SHA-256 of each session token is stored; the token itself lives in
-- the player's cookie.
create table zetamac.sessions (
    token_hash  text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
    user_id     uuid not null references zetamac.users (id) on delete cascade,
    expires_at  timestamptz not null,
    created_at  timestamptz not null default now()
);

create index sessions_user_idx on zetamac.sessions (user_id);
create index sessions_expiry_idx on zetamac.sessions (expires_at);

-- A game is created when it starts (the server picks the seed and the clock
-- starts) and finished once, when the run is handed in and checked.
create table zetamac.games (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references zetamac.users (id) on delete cascade,
    seed         text not null check (seed ~ '^[0-9a-f]{32}$'),
    config       jsonb not null check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 1000),
    config_key   text not null check (length(config_key) <= 200),
    ranked       boolean not null,
    duration_ms  integer not null check (duration_ms between 1000 and 600000),
    started_at   timestamptz not null default now(),
    finished_at  timestamptz,
    score        integer check (score between 0 and 4000),
    -- ms since the start when each answer was accepted
    times        integer[] check (cardinality(times) <= 4000),
    check ((finished_at is null) = (score is null) and (score is null) = (times is null))
);

create index games_user_finished_idx on zetamac.games (user_id, finished_at desc) where finished_at is not null;
-- The leaderboard and rank: each player's best ranked game, read from the index alone.
create index games_ranked_best_idx on zetamac.games (user_id, score desc, finished_at) where ranked and finished_at is not null;
create index games_unfinished_idx on zetamac.games (started_at) where finished_at is null;

-- Attempt counters that hold across serverless instances (src/lib/server/ratelimit.ts).
create table zetamac.rate_limits (
    key       text primary key check (length(key) <= 200),
    count     integer not null check (count >= 0),
    reset_at  timestamptz not null
);

alter table zetamac.users enable row level security;
alter table zetamac.sessions enable row level security;
alter table zetamac.games enable row level security;
alter table zetamac.rate_limits enable row level security;

do $$
declare r text;
begin
    foreach r in array array['anon', 'authenticated', 'service_role'] loop
        if exists (select 1 from pg_roles where rolname = r) then
            execute format('revoke all on schema zetamac from %I', r);
            execute format('revoke all on all tables in schema zetamac from %I', r);
            execute format('revoke all on all sequences in schema zetamac from %I', r);
            execute format('revoke all on all functions in schema zetamac from %I', r);
            execute format('alter default privileges in schema zetamac revoke all on tables from %I', r);
            execute format('alter default privileges in schema zetamac revoke all on sequences from %I', r);
            execute format('alter default privileges in schema zetamac revoke all on functions from %I', r);
        end if;
    end loop;
end $$;
