create table public.settings (id int primary key default 1 check (id = 1), week_price integer not null default 3000, month_price integer not null default 5000);
insert into public.settings (id) values (1);
grant select on public.settings to anon, authenticated; grant update on public.settings to authenticated; grant all on public.settings to service_role;
alter table public.settings enable row level security;
create policy "anyone reads settings" on public.settings for select to anon, authenticated using (true);
create policy "admin updates settings" on public.settings for update to authenticated using ((select public.has_role((select auth.uid()),'admin')));

alter table public.purchases add column plan text not null default 'video' check (plan in ('video','week','month'));
alter table public.purchases add column payer_phone text not null default '';
alter table public.purchases add column expires_at timestamptz;
alter table public.purchases alter column payment_ref set default '';
create index on public.purchases (user_id, created_at desc);
create index on public.purchases (video_id);

create or replace function public.set_purchase_expiry() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.expires_at := case new.plan when 'week' then now() + interval '7 days' when 'month' then now() + interval '30 days' else null end;
  end if;
  return new;
end $$;
create trigger purchases_expiry before update on public.purchases for each row execute function public.set_purchase_expiry();

create or replace function public.admin_exists() returns boolean language sql stable security definer set search_path = public as $$ select exists (select 1 from public.user_roles where role = 'admin') $$;
grant execute on function public.admin_exists() to anon, authenticated;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, phone) values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), coalesce(new.raw_user_meta_data->>'phone',''));
  if new.raw_user_meta_data->>'admin_signup' = 'true' and not exists (select 1 from public.user_roles where role='admin') then
    insert into public.user_roles(user_id, role) values (new.id,'admin');
  end if;
  insert into public.user_roles(user_id, role) values (new.id,'user');
  return new;
end $$;

drop policy "buyers read videos" on storage.objects;
create policy "buyers read videos" on storage.objects for select to authenticated using (bucket_id='videos' and exists (
  select 1 from public.purchases p where p.user_id=(select auth.uid()) and p.status='approved' and (
    (p.plan='video' and p.video_id in (select v.id from public.videos v where v.video_path = storage.objects.name))
    or (p.plan in ('week','month') and p.expires_at > now()))));

insert into public.videos (title, description, price, thumbnail_url, video_path) values
('Excel kwa Biashara: Mwanzo hadi Mwisho','Jifunze kutengeneza hesabu, chati na ripoti za biashara kwa Excel.',2000,'/__l5e/assets-v1/450e5801-9300-421f-aa80-4a5b0f03f0cf/demo-excel.jpg','demo/excel.mp4'),
('Kutengeneza Video kwa Simu','Jinsi ya kurekodi na kuhariri video bora kwa simu yako.',1000,'/__l5e/assets-v1/e1b5728c-882d-4ca3-b5fe-914f5ba2fc44/demo-phone.jpg','demo/phone.mp4'),
('Siri za Kuuza Zaidi Dukani','Mbinu rahisi za kuvutia wateja na kuongeza mauzo.',1000,'/__l5e/assets-v1/f69ff51b-f691-47aa-ba3f-c1d23bead305/demo-biz.jpg','demo/biz.mp4'),
('Programming kwa Wanaoanza','Hatua za kwanza katika kuandika code.',2000,'/__l5e/assets-v1/626da7d5-30c3-4552-a075-c230230e79ac/demo-code.jpg','demo/code.mp4'),
('Kilimo cha Kisasa na Teknolojia','Tumia simu na teknolojia kuboresha mavuno.',0,'/__l5e/assets-v1/05b8cf41-df4c-4937-84f5-2e8847f9bf2c/demo-farm.jpg','demo/farm.mp4'),
('Graphic Design: Logo na Poster','Buni logo na poster za kuvutia.',1000,'/__l5e/assets-v1/774a7c98-bc3e-4aef-b744-08060289900d/demo-design.jpg','demo/design.mp4');