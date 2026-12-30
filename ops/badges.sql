-- Membership in this table has no effect on Auth status or console access.
create table app_private.member_badges(
 member uuid primary key references auth.users(id) on delete cascade,
 granted_at timestamptz not null default now(),
 seen_at timestamptz
);
alter table app_private.member_badges enable row level security;
revoke all on app_private.member_badges from public,anon,authenticated;
create function public.cl_badge(member_in uuid, enabled_in boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.cl_is_owner() or enabled_in is null then raise insufficient_privilege; end if;
 if enabled_in then
 insert into app_private.member_badges(member)
 select u.id from auth.users u join public.profiles p on p.user_id=u.id
 where u.id=member_in and u.deleted_at is null
 on conflict(member) do nothing;
 else
 delete from app_private.member_badges where member=member_in;
 end if;
 if not found then raise exception 'Account or badge status changed';end if;
 insert into app_private.mod_history(actor,operation,target)
 values(auth.uid(),case when enabled_in then 'badge_granted' else 'badge_revoked' end,member_in);
end $$;
create function public.cl_badge_seen(grant_time timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.cl_allowed() then raise insufficient_privilege;end if;
 update app_private.member_badges set seen_at=now()
 where member=auth.uid() and granted_at=grant_time and seen_at is null;
end $$;
alter function public.cl_board() rename to cl_post_board;
revoke execute on function public.cl_post_board() from public,anon,authenticated;
create function public.cl_board() returns jsonb language plpgsql stable security definer set search_path=''
as $$declare b jsonb:=public.cl_post_board();begin
 if not public.cl_allowed() then return b;end if;
 return b||jsonb_build_object(
 'badgeIds',coalesce((select jsonb_agg(member order by member) from app_private.member_badges),'[]'::jsonb),
 'badgeNotice',(select jsonb_build_object('posted',granted_at,'unread',seen_at is null) from app_private.member_badges where member=auth.uid()));
end $$;
revoke execute on function public.cl_board(),public.cl_badge(uuid,boolean),public.cl_badge_seen(timestamptz) from public,anon;
grant execute on function public.cl_board(),public.cl_badge(uuid,boolean),public.cl_badge_seen(timestamptz) to authenticated;
create or replace function public.cl_console(section_in text,term text,filter_in text,page_in integer)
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
 select exists(select from app_private.member_badges b where b.member=u.id) as badged,(select jsonb_build_object('expires',expires,'reason',reason) from app_private.restrictions where member=u.id and (expires is null or expires>now())) as restriction,u.id,u.email,u.created_at as created,u.last_sign_in_at as login,u.email_confirmed_at is not null as verified,
 p.username,p.display_name as name,p.is_private as private,a.seen,a.seen>=now()-interval '2 minutes' as online
 from auth.users u left join public.profiles p on p.user_id=u.id left join app_private.member_activity a on a.id=u.id
 where u.deleted_at is null and strpos(lower(concat_ws(' ',p.username,p.display_name,u.email,u.id)),needle)>0
 and case filter_in when 'badged' then exists(select from app_private.member_badges b where b.member=u.id) when 'restricted' then exists(select from app_private.restrictions where member=u.id and (expires is null or expires>now())) when 'online' then a.seen>=now()-interval '2 minutes' when 'unverified' then u.email_confirmed_at is null when 'recent' then u.created_at>=now()-interval '1 day' else true end
 order by u.created_at desc,u.id limit 21 offset skip_rows) q;
 elsif section_in in ('reports','feedback') then
 select jsonb_agg(q) into rows_out from (
 select t.removed_at,t.id,t.created,t.changed,t.category,t.body,t.state,p.username as reporter,x.username as target,t.subject->>'kind' as kind,t.subject->>'id' as ref,t.subject->>'reply' as reply,t.target_user as author
 from app_private.support_queue t left join public.profiles p on t.sender=p.user_id left join public.profiles x on x.user_id=t.target_user
 where (t.category='report')=(section_in='reports')
 and case filter_in when 'all' then true when 'open' then t.state<>'resolved' else t.state=filter_in end
 and strpos(lower(concat_ws(' ',p.username,x.username,t.body,t.subject->>'id')),needle)>0
 order by t.created desc,t.id limit 21 offset skip_rows) q;
 end if;
 return jsonb_build_object('stats',stats,'items',coalesce(rows_out,'[]'::jsonb));
end $$;
