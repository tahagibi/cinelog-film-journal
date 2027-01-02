-- Private operational data, no user content or request payload.
create table cinelog_internal.service_samples(
 slot timestamptz primary key,
 measured timestamptz not null,
 failed smallint not null,
 missing smallint not null,
 average_ms numeric not null,
 outcomes jsonb not null
);
alter table cinelog_internal.service_samples enable row level security;
revoke all on cinelog_internal.service_samples from public,anon,authenticated;

create function public.cl_service_windows(checks_in jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if jsonb_typeof(checks_in)<>'array' or jsonb_array_length(checks_in)<>18
 or (select count(distinct e->>'id') from jsonb_array_elements(checks_in)e)<>18
 or exists(select from jsonb_array_elements(checks_in)e where e->>'id' !~ '^[a-z]{1,24}$' or
 coalesce(e->>'status','') not in ('ok','limited','failed','unknown'))
 then raise exception 'Invalid sample'; end if;
 insert into cinelog_internal.service_samples
 select date_bin(interval '5 min',now(),timestamptz '2000-01-01'),now(),
 count(*) filter(where e->>'status'='failed'), count(*) filter(where e->>'status'='unknown'),
 coalesce(round(avg((e->>'ms')::numeric)),0),jsonb_object_agg(e->>'id',e->>'status')
 from jsonb_array_elements(checks_in)e
 on conflict(slot) do update set
 measured=excluded.measured,failed=excluded.failed,missing=excluded.missing,average_ms=excluded.average_ms,outcomes=excluded.outcomes
 where (excluded.failed,excluded.missing)>=(service_samples.failed,service_samples.missing);
 delete from cinelog_internal.service_samples where slot<now()-interval '31 days';
 select jsonb_agg(to_jsonb(x) order by days) into result from (
 select days,count(*) as samples,count(*) filter(where failed>0) as failed,
 count(*) filter(where missing>0 and failed=0) as unknown,
 round(avg(average_ms)) as ms,
 max(measured) filter(where failed=0 and missing=0) as last_ok,
 max(measured) filter(where failed>0) as last_failed
 from (values (1),(7),(30)) as d(days)
 join cinelog_internal.service_samples on measured>=now()-days*interval '1 day' group by days
 ) x;
 return result;
end $$;
revoke all on function public.cl_service_windows(jsonb) from public,anon,authenticated;
grant execute on function public.cl_service_windows(jsonb) to service_role;

-- Seven days measured from observation, not the original comment date.
create table cinelog_internal.unlinked_seen(path text primary key, object_id uuid not null, observed timestamptz not null default now());
alter table cinelog_internal.unlinked_seen enable row level security;
revoke all on cinelog_internal.unlinked_seen from public,anon,authenticated;
create function public.cl_unlinked_info(actor_in uuid)
returns table(path text,created_on timestamptz,eligible_after timestamptz,object_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from app_private.console_owner where id=actor_in) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(17456302);
 delete from cinelog_internal.unlinked_seen s where not exists(select from public.cl_detached_actions(actor_in) a where a.path=s.path);
 insert into cinelog_internal.unlinked_seen as s(path,object_id)
 select a.path,o.id from public.cl_detached_actions(actor_in) a
 join storage.objects o on o.name=a.path and o.bucket_id='cinelog-text-v1'
 on conflict on constraint unlinked_seen_pkey do update set object_id=excluded.object_id,observed=now()
 where s.object_id<>excluded.object_id;
 return query select a.path,o.created_at,greatest(s.observed,o.updated_at)+interval '7 days',o.id
 from public.cl_detached_actions(actor_in) a join cinelog_internal.unlinked_seen s on s.path=a.path
 join storage.objects o on o.name=a.path and o.bucket_id='cinelog-text-v1' and s.object_id=o.id
 order by a.path;
end $$;
revoke all on function public.cl_unlinked_info(uuid) from public,anon,authenticated;
grant execute on function public.cl_unlinked_info(uuid) to service_role;
notify pgrst,'reload schema';
