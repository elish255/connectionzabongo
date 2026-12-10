create table if not exists connectionzabongo_admin_phones (
  phone text primary key check (phone ~ '^255[67][0-9]{8}$'),
  created_at timestamptz not null default now()
);

create or replace function connectionzabongo_grant_preapproved_admin() returns trigger language plpgsql as $$ begin if exists (select 1 from connectionzabongo_admin_phones where phone = new.phone) then insert into connectionzabongo_user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing; end if; return new; end $$;

drop trigger if exists connectionzabongo_users_grant_admin on connectionzabongo_users;

create trigger connectionzabongo_users_grant_admin after insert on connectionzabongo_users for each row execute function connectionzabongo_grant_preapproved_admin();

insert into connectionzabongo_admin_phones (phone) values ('255669175410') on conflict do nothing;

insert into connectionzabongo_user_roles (user_id, role)
select u.id, 'admin' from connectionzabongo_users u
join connectionzabongo_admin_phones a on a.phone = u.phone
on conflict do nothing;
