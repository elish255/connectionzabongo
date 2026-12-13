-- All tables for this website are prefixed with connectionzabongo_ so they never
-- mix with other apps sharing the same Neon database.

create extension if not exists pgcrypto;

create table if not exists connectionzabongo_users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null default '' check (char_length(full_name) <= 100),
  email text,
  phone text not null unique check (phone ~ '^255[67][0-9]{8}$'),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists connectionzabongo_sessions (
  token_hash text primary key,
  user_id uuid not null references connectionzabongo_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists connectionzabongo_sessions_user_idx on connectionzabongo_sessions(user_id);

create table if not exists connectionzabongo_user_roles (
  user_id uuid not null references connectionzabongo_users(id) on delete cascade,
  role text not null check (role in ('admin')),
  primary key (user_id, role)
);

create table if not exists connectionzabongo_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  price integer not null check (price between 0 and 5000000),
  video_path text not null,
  thumbnail_path text,
  created_at timestamptz not null default now()
);

create table if not exists connectionzabongo_dalipay_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references connectionzabongo_users(id) on delete cascade,
  video_id uuid not null references connectionzabongo_videos(id) on delete cascade,
  external_id text not null unique,
  dalipay_uuid text unique,
  reference text,
  account_number text not null,
  provider text not null,
  expected_amount integer not null check (expected_amount > 0),
  paid_amount integer,
  status text not null default 'pending'
    check (status in ('pending','processing','success','failed','error','amount_mismatch')),
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists connectionzabongo_payments_user_video_idx
  on connectionzabongo_dalipay_payments(user_id, video_id, created_at desc);

create table if not exists connectionzabongo_video_access (
  user_id uuid not null references connectionzabongo_users(id) on delete cascade,
  video_id uuid not null references connectionzabongo_videos(id) on delete cascade,
  status text not null check (status in ('paid','unpaid')),
  source text not null check (source in ('dalipay','splashpay','admin')),
  payment_id uuid references connectionzabongo_dalipay_payments(id) on delete set null,
  updated_by uuid references connectionzabongo_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
