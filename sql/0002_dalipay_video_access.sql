-- Dalipay payments + per-user, per-video access (admin or Dalipay).
-- Idempotent: safe to run more than once.

create table if not exists public.video_access (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  status text not null check (status in ('paid','unpaid')),
  source text not null check (source in ('dalipay','admin')),
  payment_id uuid,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, video_id)
);
create index if not exists video_access_video_idx on public.video_access (video_id);

grant select on public.video_access to authenticated;
grant all on public.video_access to service_role;
alter table public.video_access enable row level security;

drop policy if exists "own or admin read access" on public.video_access;
create policy "own or admin read access" on public.video_access for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

create table if not exists public.dalipay_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  external_id text not null unique check (char_length(external_id) <= 30),
  dalipay_uuid text unique,
  reference text,
  account_number text not null,
  provider text not null check (provider in ('Tigo','Airtel','Halopesa','Azampesa','Mpesa')),
  expected_amount integer not null check (expected_amount > 0),
  paid_amount integer,
  currency text not null default 'TZS',
  status text not null default 'pending'
    check (status in ('pending','processing','success','failed','error','amount_mismatch')),
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dalipay_payments_user_video_idx on public.dalipay_payments (user_id, video_id, created_at desc);

grant select on public.dalipay_payments to authenticated;
grant all on public.dalipay_payments to service_role;
alter table public.dalipay_payments enable row level security;

drop policy if exists "own or admin read payments" on public.dalipay_payments;
create policy "own or admin read payments" on public.dalipay_payments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

-- Existing admin-approved single-video purchases keep their access.
insert into public.video_access (user_id, video_id, status, source)
select distinct p.user_id, p.video_id, 'paid', 'admin'
from public.purchases p
where p.status = 'approved' and p.plan = 'video'
on conflict (user_id, video_id) do nothing;

-- Video files unlock only through video_access status 'paid'.
drop policy if exists "buyers read videos" on storage.objects;
drop policy if exists "paid access reads videos" on storage.objects;
create policy "paid access reads videos" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and exists (
    select 1 from public.video_access a
    join public.videos v on v.id = a.video_id
    where a.user_id = (select auth.uid()) and a.status = 'paid' and v.video_path = storage.objects.name));
