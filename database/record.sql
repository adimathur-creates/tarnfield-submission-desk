-- The record. Run once in a Supabase project. One line per thing that happened to a submission.
-- Lines are added, never changed or removed. "desk" is a private copy of the sample inbox, so each visitor works on their own.
create table public.tarnfield_events (
  id bigint generated always as identity primary key,
  desk uuid not null,
  file text not null check (length(file) <= 80),
  kind text not null check (kind in ('added','reread','corrected','asked_broker','broker_replied','settled','referred','quoted','declined','reopened','sent_to_policy_system','live_run')),
  person text not null check (length(person) <= 80),
  role text not null check (length(role) <= 80),
  at timestamptz not null default clock_timestamp(),
  data jsonb not null default '{}'::jsonb check (length(data::text) <= 400000),
  before text not null,   -- fingerprint of the line before this one
  print text not null     -- fingerprint of this line
);
create index tarnfield_events_desk on public.tarnfield_events (desk, id);
alter table public.tarnfield_events enable row level security;
revoke all on public.tarnfield_events from anon, authenticated;

create function public.tarnfield_no_changes() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'The record can only be added to'; end $$;
create trigger tarnfield_no_changes before update or delete on public.tarnfield_events for each row execute function public.tarnfield_no_changes();
create trigger tarnfield_no_truncate before truncate on public.tarnfield_events for each statement execute function public.tarnfield_no_changes();

create function public.tarnfield_print(before text, desk uuid, file text, kind text, person text, role text, at timestamptz, data jsonb)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|', before, desk::text, file, kind, person, role, extract(epoch from at)::text, data::text), 'UTF8')), 'hex') $$;

create function public.tarnfield_add(p_desk uuid, p_file text, p_kind text, p_person text, p_role text, p_data jsonb)
returns public.tarnfield_events language plpgsql security definer set search_path = '' as $$
declare last text; now_ timestamptz; row_ public.tarnfield_events;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_desk::text, 7));
  if (select count(*) from public.tarnfield_events e where e.desk = p_desk) >= 500 then raise exception 'This desk is full. Start a fresh one'; end if;
  if (select count(*) from public.tarnfield_events e where e.at > now() - interval '1 day') >= 8000 then raise exception 'The demo has reached its daily limit'; end if;
  select e.print into last from public.tarnfield_events e where e.desk = p_desk order by e.id desc limit 1;
  last := coalesce(last, 'start'); now_ := clock_timestamp();
  insert into public.tarnfield_events (desk, file, kind, person, role, at, data, before, print)
  values (p_desk, p_file, p_kind, p_person, p_role, now_, p_data, last, public.tarnfield_print(last, p_desk, p_file, p_kind, p_person, p_role, now_, p_data))
  returning * into row_;
  return row_;
end $$;

create function public.tarnfield_read(p_desk uuid) returns setof public.tarnfield_events
language sql stable security definer set search_path = '' as $$ select * from public.tarnfield_events e where e.desk = p_desk order by e.id $$;

-- Works out every fingerprint again. Returns the first line that no longer matches, or null if all is well.
create function public.tarnfield_check(p_desk uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select min(id) from (select e.*, lag(e.print, 1, 'start') over (order by e.id) as should_follow from public.tarnfield_events e where e.desk = p_desk) x
  where x.before <> x.should_follow or x.print <> public.tarnfield_print(x.before, x.desk, x.file, x.kind, x.person, x.role, x.at, x.data) $$;

create function public.tarnfield_live_today() returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.tarnfield_events e where e.kind = 'live_run' and e.at > now() - interval '1 day' $$;

revoke all on function public.tarnfield_add, public.tarnfield_read, public.tarnfield_check, public.tarnfield_live_today, public.tarnfield_print, public.tarnfield_no_changes from public;
grant execute on function public.tarnfield_add, public.tarnfield_read, public.tarnfield_check, public.tarnfield_live_today to anon, authenticated, service_role;
