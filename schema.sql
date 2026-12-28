begin;
create table if not exists public.members(
 id uuid primary key references auth.users on delete cascade,
 person text unique not null check(person in ('Philipp','Leonie')));
create table if not exists public.house(
 id int primary key check(id=1), version bigint not null default 0,
 data jsonb not null default '{}' check(jsonb_typeof(data)='object' and octet_length(data::text)<4000000));
insert into public.house(id) values(1) on conflict do nothing;
create table if not exists public.devices(
 endpoint text primary key, owner uuid references public.members on delete cascade not null,
 sub jsonb not null check(octet_length(sub::text)<4096));
create table if not exists public.usage_log(
 owner uuid references public.members on delete cascade, bucket text, n int default 1,primary key(owner,bucket));
alter table public.members enable row level security;
alter table public.house enable row level security;
alter table public.devices enable row level security;
alter table public.usage_log enable row level security;
revoke all on public.members,public.house,public.devices,public.usage_log from public,anon,authenticated;
grant select on public.members,public.house to authenticated;
grant update(version,data) on public.house to authenticated;
grant all on public.members,public.house,public.devices,public.usage_log to service_role;
drop policy if exists own on public.members;
create policy own on public.members for select to authenticated using(id=(select auth.uid()));
drop policy if exists reading on public.house;
create policy reading on public.house for select to authenticated using(exists(select 1 from public.members));
drop policy if exists writing on public.house;
create policy writing on public.house for update to authenticated using(exists(select 1 from public.members)) with check(exists(select 1 from public.members));
create or replace function public.bump() returns trigger language plpgsql set search_path='' as $$
begin
 if new.version<>old.version+1 then raise exception 'version'; end if;
 return new;
end $$;
drop trigger if exists version_guard on public.house;
create trigger version_guard before update on public.house for each row execute function public.bump();
create or replace function public.charge(p uuid,b text) returns int language sql set search_path='' as $$
 insert into public.usage_log(owner,bucket) values(p,b)
 on conflict(owner,bucket) do update set n=public.usage_log.n+1 returning n;
$$;
revoke execute on function public.charge(uuid,text) from public,anon,authenticated;
grant execute on function public.charge(uuid,text) to service_role;
do $$ begin
 if not exists(select from pg_publication_tables where pubname='supabase_realtime' and tablename='house' and schemaname='public') then
 alter publication supabase_realtime add table public.house;
 end if;
end $$;
commit;
-- Add private, deduplicated push delivery history. Existing household rows stay untouched.
begin;
create table if not exists public.reminder_deliveries (
  endpoint text not null references public.devices(endpoint) on delete cascade,
  event_key text not null check(length(event_key) between 1 and 180),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key(endpoint,event_key)
);
alter table public.reminder_deliveries enable row level security;
revoke all on public.reminder_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.reminder_deliveries to service_role;
create or replace function public.claim_reminder(p_endpoint text,p_event text)
returns boolean language sql set search_path='' as $$
  with claimed as (
    insert into public.reminder_deliveries(endpoint,event_key,claimed_at)
    values(p_endpoint,p_event,now())
    on conflict(endpoint,event_key) do update set claimed_at=now()
      where public.reminder_deliveries.sent_at is null
        and public.reminder_deliveries.claimed_at < now() - interval '10 minutes'
    returning 1
  ) select exists(select 1 from claimed);
$$;
revoke execute on function public.claim_reminder(text,text) from public,anon,authenticated;
grant execute on function public.claim_reminder(text,text) to service_role;
commit;
