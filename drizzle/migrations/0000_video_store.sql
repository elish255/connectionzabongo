create type public.app_role as enum ('admin','user');
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text not null default '', phone text not null default '', created_at timestamptz not null default now());
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade not null, role app_role not null, unique(user_id, role));
grant select on public.user_roles to authenticated; grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create or replace function public.has_role(_user_id uuid, _role app_role) returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.user_roles where user_id=_user_id and role=_role) $$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
create policy "own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

grant select, update on public.profiles to authenticated; grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "own or admin read" on public.profiles for select to authenticated using (id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "own update" on public.profiles for update to authenticated using (id = auth.uid());

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone) values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'phone',''));
  if not exists (select 1 from public.user_roles where role='admin') then
    insert into public.user_roles(user_id, role) values (new.id,'admin');
  end if;
  insert into public.user_roles(user_id, role) values (new.id,'user');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.videos (id uuid primary key default gen_random_uuid(), title text not null, description text not null default '', price integer not null default 0, thumbnail_url text, video_path text not null, created_at timestamptz not null default now());
grant select on public.videos to anon, authenticated; grant insert, update, delete on public.videos to authenticated; grant all on public.videos to service_role;
alter table public.videos enable row level security;
create policy "anyone views" on public.videos for select to anon, authenticated using (true);
create policy "admin insert" on public.videos for insert to authenticated with check (public.has_role(auth.uid(),'admin'));
create policy "admin update" on public.videos for update to authenticated using (public.has_role(auth.uid(),'admin'));
create policy "admin delete" on public.videos for delete to authenticated using (public.has_role(auth.uid(),'admin'));

create table public.purchases (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, video_id uuid not null references public.videos(id) on delete cascade, payment_ref text not null, status text not null default 'pending' check (status in ('pending','approved','rejected')), created_at timestamptz not null default now());
grant select, insert, update on public.purchases to authenticated; grant all on public.purchases to service_role;
alter table public.purchases enable row level security;
create policy "own or admin read" on public.purchases for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "own insert pending" on public.purchases for insert to authenticated with check (user_id = auth.uid() and status='pending');
create policy "admin update" on public.purchases for update to authenticated using (public.has_role(auth.uid(),'admin'));

create policy "admin manage videos files" on storage.objects for all to authenticated using (bucket_id in ('videos','thumbnails') and public.has_role(auth.uid(),'admin')) with check (bucket_id in ('videos','thumbnails') and public.has_role(auth.uid(),'admin'));
create policy "buyers read videos" on storage.objects for select to authenticated using (bucket_id='videos' and exists (select 1 from public.purchases p join public.videos v on v.id=p.video_id where p.user_id=auth.uid() and p.status='approved' and v.video_path=storage.objects.name));
create policy "public thumbnails" on storage.objects for select to anon, authenticated using (bucket_id='thumbnails');