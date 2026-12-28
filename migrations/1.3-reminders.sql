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
