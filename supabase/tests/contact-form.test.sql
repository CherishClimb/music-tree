-- Local check of contact-form.sql in a throwaway Postgres with Supabase-like roles.
\set ON_ERROR_STOP on
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase's old default: new tables and functions are open to the API roles.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
\i /work/contact-form.sql
\i /work/contact-form.sql
\echo '--- visitors and signed-in users are refused'
do $$
declare r text; denied int := 0;
begin
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    begin perform public.contact_form_allow(); exception when insufficient_privilege then denied := denied + 1; end;
    begin perform 1 from public.contact_form_usage; exception when insufficient_privilege then denied := denied + 1; end;
    begin insert into public.contact_form_usage values (now(), 0); exception when insufficient_privilege then denied := denied + 1; end;
    begin update public.contact_form_usage set sent = 0; exception when insufficient_privilege then denied := denied + 1; end;
    begin delete from public.contact_form_usage; exception when insufficient_privilege then denied := denied + 1; end;
    reset role;
  end loop;
  if denied <> 10 then raise exception 'expected 10 refusals, got %', denied; end if;
  raise notice 'PASS 10 of 10 visitor and user actions refused';
end $$;
\echo '--- limits and clean-up (run as the function)'
set role service_role;
do $$
declare allowed int := 0; refused int := 0; results text := '';
begin
  for i in 1..12 loop
    if public.contact_form_allow() then allowed := allowed + 1; else refused := refused + 1; end if;
  end loop;
  if allowed <> 10 or refused <> 2 then raise exception 'hourly: % allowed, % refused', allowed, refused; end if;
  raise notice 'PASS hourly limit: 10 of 12 allowed';

  delete from public.contact_form_usage;
  insert into public.contact_form_usage values
    (date_trunc('hour', now()) - interval '3 hours', 9), (date_trunc('hour', now()) - interval '5 hours', 9),
    (date_trunc('hour', now()) - interval '23 hours', 9), (date_trunc('hour', now()) - interval '30 hours', 50),
    (date_trunc('hour', now()) - interval '3 days', 7);
  for i in 1..4 loop results := results || case when public.contact_form_allow() then 't' else 'f' end; end loop;
  if results <> 'tttf' then raise exception 'daily: %', results; end if;
  raise notice 'PASS daily limit: 27 recent, then 3 more allowed and the 31st refused; older counts ignored';
  if exists (select 1 from public.contact_form_usage where hour < now() - interval '2 days') then raise exception 'old counts kept'; end if;
  raise notice 'PASS counts older than two days removed';
end $$;
reset role;
do $$
begin
  if (select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_name = 'contact_form_usage') <> 'hour,sent' then raise exception 'unexpected columns'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.contact_form_usage'::regclass) then raise exception 'RLS off'; end if;
  if (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r') <> 1 then raise exception 'other tables created'; end if;
  if has_function_privilege('anon', 'public.contact_form_allow()', 'execute') or has_function_privilege('authenticated', 'public.contact_form_allow()', 'execute') or has_function_privilege('public', 'public.contact_form_allow()', 'execute') then raise exception 'visitors may run the function'; end if;
  if has_table_privilege('anon', 'public.contact_form_usage', 'select,insert,update,delete,truncate') or has_table_privilege('authenticated', 'public.contact_form_usage', 'select,insert,update,delete,truncate') then raise exception 'visitors have table rights'; end if;
  raise notice 'PASS visitors and users have no right on the function or the table';
  raise notice 'PASS only the columns hour and sent; row level security on; no other table created';
end $$;
