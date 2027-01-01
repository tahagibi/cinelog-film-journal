-- Keep at most one activity record per account and Istanbul day.
create table app_private.active_dates(
 day date not null, member uuid not null references auth.users(id) on delete cascade,
 primary key(day,member)
);
alter table app_private.active_dates enable row level security;
revoke all on app_private.active_dates from public,anon,authenticated;
create table app_private.activity_start(started timestamptz not null default now());
alter table app_private.activity_start enable row level security;
revoke all on app_private.activity_start from public,anon,authenticated;
insert into app_private.activity_start default values;
create function app_private.record_active_day() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or (old.seen at time zone 'Europe/Istanbul')::date is distinct from (new.seen at time zone 'Europe/Istanbul')::date then
 insert into app_private.active_dates values((new.seen at time zone 'Europe/Istanbul')::date,new.id) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function app_private.record_active_day() from public,anon,authenticated;
create trigger cinelog_activity_day after insert or update of seen on app_private.member_activity for each row execute function app_private.record_active_day();
insert into app_private.active_dates select (seen at time zone 'Europe/Istanbul')::date,id from app_private.member_activity
where (seen at time zone 'Europe/Istanbul')::date=(now() at time zone 'Europe/Istanbul')::date on conflict do nothing;

create function app_private.audit_ticket_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.state is distinct from new.state and public.cl_is_owner() then
 insert into app_private.mod_history(actor,operation,target,reason) values(auth.uid(),'ticket',new.id,old.state||' → '||new.state);
 end if;
 return new;
end $$;
revoke all on function app_private.audit_ticket_change() from public,anon,authenticated;
create trigger cinelog_ticket_audit after update of state on app_private.support_queue for each row execute function app_private.audit_ticket_change();

create function public.cl_management(view_in text, step_in text default 'day', offset_in integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 today date:=(now() at time zone 'Europe/Istanbul')::date;
 since_day date:=(select (started at time zone 'Europe/Istanbul')::date from app_private.activity_start);
 stride interval;
begin
 if public.cl_is_owner() is not true or public.cl_allowed() is not true then raise insufficient_privilege;end if;
 if view_in='growth' then
 if step_in not in ('day','week','month') then raise exception 'Invalid period';end if;
 stride:=('1 '||step_in)::interval;
 return (with spans as (select d::date as start_at,(d+stride)::date as ends from generate_series(
 date_trunc(step_in,today::timestamp)-11*stride,date_trunc(step_in,today::timestamp),stride)d)
 select jsonb_build_object('since',since_day,'series',jsonb_agg(jsonb_build_object(
 'day',start_at,'active',case when ends>since_day then (select count(distinct member) from app_private.active_dates where day>=start_at and day<ends) end,
 'joined',(select count(*) from auth.users where deleted_at is null and created_at>=start_at::timestamp at time zone 'Europe/Istanbul' and created_at<ends::timestamp at time zone 'Europe/Istanbul')
 ) order by start_at)) from spans);
 elsif view_in='audit' then
 return coalesce((select jsonb_agg(to_jsonb(q)) from (select m.at_time,m.operation,m.reason,m.target,m.actor,p.username as moderator,t.username as subject
 from app_private.mod_history m left join public.profiles p on p.user_id=m.actor left join public.profiles t on t.user_id=m.target
 order by m.at_time desc,m.operation,m.target,m.reason limit 21 offset greatest(0,offset_in)) q),'[]');
 elsif view_in='films' then
 return coalesce((select jsonb_agg(to_jsonb(q)) from (select f.title,f.year,count(distinct u.user_id) as total
 from public.user_films u join public.films f on u.film_id=f.id join auth.users a on a.id=u.user_id
 where u.watched and f.source='tmdb' and f.source_id not like 'tv-%' and a.deleted_at is null
 group by f.id order by total desc,f.title,f.id limit 10)q),'[]');
 elsif view_in='health' then
 return jsonb_build_object('queued',(select count(*) from app_private.account_cleanup),'checked',now());
 end if;
 raise exception 'Invalid view';
end $$;
revoke all on function public.cl_management(text,text,integer) from public,anon;
grant execute on function public.cl_management(text,text,integer) to authenticated;

-- Only the server receives exact cleanup paths. Never include a recoverable parent.
create function public.cl_detached_actions(actor_in uuid) returns table(path text)
language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o where exists(select from app_private.console_owner where id=actor_in)
 and o.bucket_id='cinelog-text-v1' and o.name ~ '^actions/[a-f0-9-]{36}_[a-f0-9-]{36}/[A-Za-z0-9_-]+$'
 and o.created_at<now()-interval '10 minutes'
 and not exists(select from storage.objects p where p.bucket_id=o.bucket_id
 and (p.name='posts/'||split_part(o.name,'/',2) or (p.name ~ '^bin/[0-9]{13}/posts/' and split_part(p.name,'/',4)=split_part(o.name,'/',2))))
 order by o.name limit 500
$$;
create function public.cl_admin_log(actor_in uuid,op_in text,target_in uuid,reason_in text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from app_private.console_owner where id=actor_in)
 or op_in not in ('delete_requested','deleted','delete_failed','clean_actions','clean_requested')
 or target_in='13c9202c-f14d-41ec-9a27-cc699b2b1182' or exists(select from app_private.console_owner where id=target_in)
 then raise insufficient_privilege;end if;
 insert into app_private.mod_history(actor,operation,target,reason) values(actor_in,op_in,target_in,left(reason_in,300));
end $$;
revoke all on function public.cl_detached_actions(uuid),public.cl_admin_log(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.cl_detached_actions(uuid),public.cl_admin_log(uuid,text,uuid,text) to service_role;
