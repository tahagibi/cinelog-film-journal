-- Independent CineLog project only. No existing application/user rows are modified.
create table public.cinelog_health_probe (
  singleton boolean primary key default true check (singleton),
  checked_at timestamptz not null
);
create table public.cinelog_health_samples (
  slot timestamptz primary key,
  checked_at timestamptz not null,
  failed integer not null check (failed between 0 and 30),
  total integer not null check (total between 0 and 30 and total >= failed)
);
create table public.cinelog_health_errors (
  slot timestamptz primary key,
  failures bigint not null check (failures > 0)
);
alter table public.cinelog_health_probe enable row level security;
alter table public.cinelog_health_samples enable row level security;
alter table public.cinelog_health_errors enable row level security;
revoke all on public.cinelog_health_probe, public.cinelog_health_samples, public.cinelog_health_errors from public, anon, authenticated;
grant select, insert, update, delete on public.cinelog_health_probe, public.cinelog_health_samples, public.cinelog_health_errors to service_role;

create function public.cl_health_write() returns boolean
language sql security invoker set search_path = '' as $$
  insert into public.cinelog_health_probe(singleton,checked_at) values(true,now())
  on conflict(singleton) do update set checked_at=excluded.checked_at
  returning singleton
$$;
create function public.cl_health_meta() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'rls', not exists(select from pg_catalog.pg_tables where schemaname='public' and not rowsecurity),
    'diagnostic_private', not exists(
      select from (values ('public.cinelog_health_probe'), ('public.cinelog_health_samples'), ('public.cinelog_health_errors')) v(t)
      where has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE')
         or has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE')
    ),
    'db_bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'storage_bytes', (select coalesce(sum(case when (metadata->>'size') ~ '^[0-9]{1,15}$' then (metadata->>'size')::numeric else 0 end),0) from storage.objects),
    'storage_objects', (select count(*) from storage.objects)
  )
$$;
create function public.cl_health_error() returns void
language sql security invoker set search_path = '' as $$
  insert into public.cinelog_health_errors(slot,failures)
  values (date_bin(interval '5 minutes',now(),timestamptz '2000-01-01'),1)
  on conflict(slot) do update set failures=cinelog_health_errors.failures+1
$$;
create function public.cl_health_record(failed_in integer,total_in integer) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  current_slot timestamptz := date_bin(interval '5 minutes',now(),timestamptz '2000-01-01');
begin
  insert into public.cinelog_health_samples(slot,checked_at,failed,total)
  values(current_slot,now(),failed_in,total_in)
  on conflict(slot) do update set checked_at=excluded.checked_at, failed=greatest(cinelog_health_samples.failed,excluded.failed), total=greatest(cinelog_health_samples.total,excluded.total);
  delete from public.cinelog_health_samples where slot < now()-interval '48 hours';
  delete from public.cinelog_health_errors where slot < now()-interval '48 hours';
  return jsonb_build_object(
    'errors',coalesce((select sum(failures) from public.cinelog_health_errors where slot >= now()-interval '24 hours'),0),
    'samples',(select count(*) from public.cinelog_health_samples where slot >= now()-interval '24 hours'),
    'failed_samples',(select count(*) from public.cinelog_health_samples where slot >= now()-interval '24 hours' and failed>0),
    'recent',coalesce((select jsonb_agg(to_jsonb(s) order by s.slot desc) from
      (select slot,checked_at,failed,total from public.cinelog_health_samples where slot >= now()-interval '24 hours' order by slot desc limit 24) s),'[]'::jsonb)
  );
end $$;
revoke all on function public.cl_health_write(),public.cl_health_meta(),public.cl_health_error(),public.cl_health_record(integer,integer) from public,anon,authenticated;
grant execute on function public.cl_health_write(),public.cl_health_meta(),public.cl_health_error(),public.cl_health_record(integer,integer) to service_role;
notify pgrst,'reload schema';
