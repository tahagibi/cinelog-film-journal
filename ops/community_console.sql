-- Run once on the independent CineLog project. The owner binding is immutable
-- across profile edits and is removed automatically if the login is deleted.
create table app_private.console_owner (
 id uuid primary key references auth.users(id) on delete cascade
);
insert into app_private.console_owner values ('447d2325-0a41-4b58-acfc-595c0e5836fd');
create table app_private.member_activity (
 id uuid primary key references auth.users(id) on delete cascade,
 seen timestamptz not null default now()
);
create index member_activity_time on app_private.member_activity(seen desc);
create table app_private.support_queue (
 id uuid primary key default gen_random_uuid(),
 sender uuid references auth.users(id) on delete set null,
 category text not null check(category in ('report','feedback','bug')),
 body text not null check(char_length(body) between 1 and 2000),
 target_user uuid,
 subject jsonb,
 state text not null default 'new' check(state in ('new','reviewing','resolved')),
 created timestamptz not null default now(),
 changed timestamptz not null default now()
);
create unique index one_open_report on app_private.support_queue(sender,subject) where category='report' and state<>'resolved';
create index support_sort on app_private.support_queue(created desc);
create index support_sender on app_private.support_queue(sender,created desc);
alter table app_private.console_owner enable row level security;
alter table app_private.member_activity enable row level security;
alter table app_private.support_queue enable row level security;
revoke all on app_private.console_owner,app_private.member_activity,app_private.support_queue from public,anon,authenticated;

create function public.cl_is_owner() returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from app_private.console_owner where id=auth.uid()) $$;
create function public.cl_ping() returns void language sql security definer set search_path=''
as $$ insert into app_private.member_activity as a(id) values(auth.uid())
on conflict(id) do update set seen=now() where a.seen < now()-interval '35 seconds' $$;

create function public.cl_feedback(category_in text,body_in text) returns void language plpgsql security definer set search_path=''
as $$
declare me uuid:=auth.uid();
begin
 if me is null or category_in not in ('bug','feedback') or length(btrim(body_in)) not between 5 and 2000 then raise exception 'Invalid feedback'; end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,0));
 if (select count(*) from app_private.support_queue where sender=me and category<>'report' and created>now()-interval '1 hour')>=8 then raise exception 'Feedback limit'; end if;
 insert into app_private.support_queue(sender,category,body) values(me,category_in,btrim(body_in));
end $$;

-- Only the authenticated report handler may record a validated subject.
create function public.cl_report(sender_in uuid,author_in uuid,subject_in jsonb,reason_in text) returns void language sql security definer set search_path=''
as $$ insert into app_private.support_queue(sender,category,body,target_user,subject)
values(sender_in,'report',reason_in,author_in,subject_in) on conflict do nothing $$;
revoke execute on function public.cl_report(uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.cl_report(uuid,uuid,jsonb,text) to service_role;

create function public.cl_set_state(ticket uuid,next_state text) returns void language plpgsql security definer set search_path=''
as $$ begin
 if not public.cl_is_owner() then raise insufficient_privilege; end if;
 update app_private.support_queue set state=next_state,changed=now() where id=ticket;
 if not found then raise exception 'Missing ticket'; end if;
end $$;

create function public.cl_console(section_in text,term text,filter_in text,page_in integer)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare needle text:=lower(left(trim(coalesce(term,'')),100));
 skip_rows integer:=least(1000000,greatest(page_in,0))*20;
 stats jsonb; rows_out jsonb;
begin
 if not public.cl_is_owner() then raise insufficient_privilege; end if;
 select jsonb_build_object(
 'total',count(*),'verified',count(u.email_confirmed_at),
 'newDay',count(*) filter(where u.created_at>=now()-interval '1 day'),
 'online',count(*) filter(where a.seen>=now()-interval '2 minutes'),
 'day',count(*) filter(where a.seen>=now()-interval '24 hours'),
 'week',count(*) filter(where a.seen>=now()-interval '7 days'),
 'month',count(*) filter(where a.seen>=now()-interval '30 days'),
 'reports',(select count(*) from app_private.support_queue where category='report' and state<>'resolved'),
 'feedback',(select count(*) from app_private.support_queue where category<>'report' and state<>'resolved'),
 'reviews',(select count(*) from public.reviews r join auth.users x on x.id=r.user_id),
 'comments',(select count(*) from public.review_comments r join auth.users x on x.id=r.user_id),
 'asOf',now()) into stats from auth.users u left join app_private.member_activity a on u.id=a.id where u.deleted_at is null;
 if section_in='accounts' then
 select jsonb_agg(q) into rows_out from (
 select u.id,u.email,u.created_at as created,u.last_sign_in_at as login,u.email_confirmed_at is not null as verified,
 p.username,p.display_name as name,p.is_private as private,a.seen,a.seen>=now()-interval '2 minutes' as online
 from auth.users u left join public.profiles p on p.user_id=u.id left join app_private.member_activity a on a.id=u.id
 where u.deleted_at is null and strpos(lower(concat_ws(' ',p.username,p.display_name,u.email,u.id)),needle)>0
 and case filter_in when 'online' then a.seen>=now()-interval '2 minutes' when 'unverified' then u.email_confirmed_at is null when 'recent' then u.created_at>=now()-interval '1 day' else true end
 order by u.created_at desc,u.id limit 21 offset skip_rows) q;
 elsif section_in in ('reports','feedback') then
 select jsonb_agg(q) into rows_out from (
 select t.id,t.created,t.changed,t.category,t.body,t.state,p.username as reporter,x.username as target,t.subject->>'kind' as kind,t.subject->>'id' as ref,t.subject->>'reply' as reply,t.target_user as author
 from app_private.support_queue t left join public.profiles p on t.sender=p.user_id left join public.profiles x on x.user_id=t.target_user
 where (t.category='report')=(section_in='reports')
 and case filter_in when 'all' then true when 'open' then t.state<>'resolved' else t.state=filter_in end
 and strpos(lower(concat_ws(' ',p.username,x.username,t.body,t.subject->>'id')),needle)>0
 order by t.created desc,t.id limit 21 offset skip_rows) q;
 end if;
 return jsonb_build_object('stats',stats,'items',coalesce(rows_out,'[]'::jsonb));
end $$;
revoke execute on function public.cl_is_owner(),public.cl_ping(),public.cl_feedback(text,text),public.cl_console(text,text,text,integer),public.cl_set_state(uuid,text) from public,anon;
grant execute on function public.cl_is_owner(),public.cl_ping(),public.cl_feedback(text,text),public.cl_console(text,text,text,integer),public.cl_set_state(uuid,text) to authenticated;
