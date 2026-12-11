-- Shared contact form: hourly message count for spam protection.
-- Run once in the Supabase SQL Editor. It stores no personal data and does
-- not touch any existing table, account or setting.
-- Undo: drop function public.contact_form_allow(); drop table public.contact_form_usage;

create table if not exists public.contact_form_usage (
  hour timestamptz primary key,
  sent integer not null default 0
);

-- Visitors and signed-in users get no access. Only the contact function,
-- which runs with the project's secret key, may count.
alter table public.contact_form_usage enable row level security;
revoke all on table public.contact_form_usage from public, anon, authenticated;
grant select, insert, update, delete on table public.contact_form_usage to service_role;

-- Returns true and counts the message if fewer than 10 were sent this hour
-- and fewer than 30 in the last 24 hours. Counts older than two days are removed.
create or replace function public.contact_form_allow()
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  this_hour timestamptz := date_trunc('hour', now());
  in_hour integer;
  in_day integer;
begin
  perform pg_advisory_xact_lock(hashtext('public.contact_form_allow'));
  delete from public.contact_form_usage where hour < now() - interval '2 days';
  select coalesce(sum(sent) filter (where hour = this_hour), 0),
         coalesce(sum(sent) filter (where hour > now() - interval '24 hours'), 0)
    into in_hour, in_day
    from public.contact_form_usage;
  if in_hour >= 10 or in_day >= 30 then
    return false;
  end if;
  insert into public.contact_form_usage (hour, sent) values (this_hour, 1)
    on conflict (hour) do update set sent = public.contact_form_usage.sent + 1;
  return true;
end;
$$;

revoke all on function public.contact_form_allow() from public, anon, authenticated;
grant execute on function public.contact_form_allow() to service_role;
