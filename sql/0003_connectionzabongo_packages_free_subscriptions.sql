alter table connectionzabongo_videos
  add column if not exists is_free boolean not null default false;

create table if not exists connectionzabongo_packages (
  code text primary key check (code in ('wiki', 'mwezi')),
  name text not null check (char_length(name) between 1 and 50),
  price integer not null check (price between 1 and 5000000),
  duration_days integer not null check (duration_days > 0),
  updated_at timestamptz not null default now()
);

insert into connectionzabongo_packages (code, name, price, duration_days) values
  ('wiki', 'Wiki', 3000, 7),
  ('mwezi', 'Mwezi', 5000, 30)
on conflict (code) do nothing;

alter table connectionzabongo_dalipay_payments
  add column if not exists package_code text not null default 'video'
    check (package_code in ('video', 'wiki', 'mwezi'));

alter table connectionzabongo_dalipay_payments
  alter column video_id drop not null;

alter table connectionzabongo_dalipay_payments
  drop constraint if exists connectionzabongo_payments_target_check;

alter table connectionzabongo_dalipay_payments
  add constraint connectionzabongo_payments_target_check
  check ((package_code = 'video' and video_id is not null) or (package_code <> 'video' and video_id is null));

create table if not exists connectionzabongo_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references connectionzabongo_users(id) on delete cascade,
  package_code text not null references connectionzabongo_packages(code),
  payment_id uuid not null unique references connectionzabongo_dalipay_payments(id) on delete cascade,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > starts_at)
);

create index if not exists connectionzabongo_subscriptions_user_idx
  on connectionzabongo_subscriptions(user_id, expires_at desc);
