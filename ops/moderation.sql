create table app_private.restrictions (
 member uuid primary key references auth.users on delete cascade,
 expires timestamptz,
 reason text not null check(length(reason) between 3 and 300)
);
create table app_private.bulletins (
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 1 and 90),
 body text not null check(length(body) between 1 and 1200), created timestamptz not null default now()
);
create table app_private.dismissals (
 member uuid references auth.users on delete cascade,
 notice uuid references app_private.bulletins on delete cascade, primary key(member,notice)
);
create table app_private.mod_history (
 actor uuid, operation text, target uuid, reason text, at_time timestamptz default now()
);
alter table app_private.restrictions enable row level security;
alter table app_private.bulletins enable row level security;
alter table app_private.dismissals enable row level security;
alter table app_private.mod_history enable row level security;
revoke all on app_private.restrictions,app_private.bulletins,app_private.dismissals,app_private.mod_history from public,anon,authenticated;
alter table app_private.support_queue add column removed_at timestamptz;
create function public.cl_allowed() returns boolean language sql security definer stable set search_path=''
as $$ select auth.uid() is not null and not exists(select from app_private.restrictions where member=auth.uid() and (expires is null or expires>now())) $$;
revoke execute on function public.cl_allowed() from public,anon;
grant execute on function public.cl_allowed() to authenticated;
do $$declare tbl text; begin
 foreach tbl in array array['blocks','like_settings','profiles','films','follows','user_films','film_notes','reviews','review_ratings','review_likes','review_comments'] loop
 execute format('create policy active_cinelog_account on public.%I as restrictive for all to authenticated using ((select public.cl_allowed())) with check ((select public.cl_allowed()))',tbl);
 end loop;
end $$;

create function public.cl_restrict(member_in uuid,days_in integer,reason_in text) returns void language plpgsql security definer set search_path=''
as $$begin
 if not public.cl_is_owner() or member_in is null or exists(select from app_private.console_owner where id=member_in) then raise insufficient_privilege; end if;
 if days_in is null or days_in not in (-1,0,1,3,7,30) then raise exception 'Bad duration'; end if;
 if days_in=-1 then
 delete from app_private.restrictions where member=member_in;
 else
 insert into app_private.restrictions values(member_in,case when days_in>0 then now()+make_interval(days=>days_in) end,btrim(reason_in))
 on conflict(member) do update set reason=excluded.reason,expires=excluded.expires;
 delete from app_private.member_activity where id=member_in;
 end if;
 insert into app_private.mod_history(actor,operation,target,reason) values(auth.uid(),'restriction/'||days_in,member_in,left(reason_in,300));
end $$;

create function public.cl_board() returns jsonb language plpgsql stable security definer set search_path=''
as $$begin
 if not public.cl_allowed() then
 return jsonb_build_object('blocked',true,'restriction',(select jsonb_build_object('expires',expires,'reason',reason) from app_private.restrictions where member=auth.uid()));
 end if;
 return jsonb_build_object('blocked',false,'notices',coalesce((select jsonb_agg(to_jsonb(b)||jsonb_build_object('dismissed',d.notice is not null) order by b.created desc)
 from app_private.bulletins b left join app_private.dismissals d on d.notice=b.id and d.member=auth.uid()),'[]'::jsonb));
end $$;
create function public.cl_notice(op text,notice_id uuid,title_in text,body_in text) returns void language plpgsql security definer set search_path=''
as $$begin
 if not public.cl_allowed() then raise insufficient_privilege; end if;
 if op='dismiss' then
 insert into app_private.dismissals values(auth.uid(),notice_id) on conflict do nothing;
 return;
 end if;
 if not public.cl_is_owner() then raise insufficient_privilege; end if;
 if op='publish' then
 insert into app_private.bulletins(title,body) values(btrim(title_in),btrim(body_in)) returning id into notice_id;
 elsif op='withdraw' then
 delete from app_private.bulletins where id=notice_id;
 else raise exception 'Invalid action';
 end if;
 insert into app_private.mod_history(actor,operation,target) values(auth.uid(),op,notice_id);
end $$;

-- Only validated reports can be used. Storage removals finish via the server.
create function public.cl_removal(ticket uuid) returns jsonb language plpgsql security definer set search_path=''
as $$declare r app_private.support_queue;
begin
 if not public.cl_is_owner() then raise insufficient_privilege; end if;
 select * into strict r from app_private.support_queue where id=ticket and category='report' and removed_at is null for update;
 case r.subject->>'kind'
 when 'review' then delete from public.reviews where id=(r.subject->>'id')::uuid and user_id=r.target_user;
 when 'comment' then delete from public.review_comments where id=(r.subject->>'id')::uuid and user_id=r.target_user;
 when 'post','message' then return jsonb_build_object('subject',r.subject,'author',r.target_user);
 else raise exception 'Unsupported';
 end case;
 if not found then raise exception 'Missing item'; end if;
 update app_private.support_queue set removed_at=now(),changed=now(),state='resolved' where category='report' and subject=r.subject and removed_at is null;
 insert into app_private.mod_history(actor,operation,target) values(auth.uid(),'remove',ticket);
 return null;
end $$;
create function public.cl_finish_removal(ticket uuid,actor_in uuid) returns void language plpgsql security definer set search_path=''
as $$begin
 if not exists(select from app_private.console_owner where id=actor_in) then raise insufficient_privilege; end if;
 update app_private.support_queue set removed_at=now(),changed=now(),state='resolved' where category='report' and removed_at is null and subject=(select subject from app_private.support_queue where id=ticket and subject->>'kind' in ('post','message'));
 if found then insert into app_private.mod_history(actor,operation,target) values(actor_in,'remove',ticket); end if;
end $$;
revoke execute on function public.cl_finish_removal(uuid,uuid) from public,anon,authenticated;
grant execute on function public.cl_finish_removal(uuid,uuid) to service_role;
revoke execute on function public.cl_removal(uuid),public.cl_board(),public.cl_restrict(uuid,integer,text),public.cl_notice(text,uuid,text,text) from public,anon;
grant execute on function public.cl_removal(uuid),public.cl_board(),public.cl_restrict(uuid,integer,text),public.cl_notice(text,uuid,text,text) to authenticated;
create or replace function public.cl_ping() returns void language sql security definer set search_path=''
as $$ insert into app_private.member_activity as a(id) select auth.uid() where public.cl_allowed()
on conflict(id) do update set seen=now() where a.seen < now()-interval '35 seconds' $$;

create or replace function public.cl_feedback(category_in text,body_in text) returns void language plpgsql security definer set search_path=''
as $$
declare me uuid:=auth.uid();
begin
 if not public.cl_allowed() or me is null or category_in not in ('bug','feedback') or length(btrim(body_in)) not between 5 and 2000 then raise exception 'Invalid feedback'; end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,0));
 if (select count(*) from app_private.support_queue where sender=me and category<>'report' and created>now()-interval '1 hour')>=8 then raise exception 'Feedback limit'; end if;
 insert into app_private.support_queue(sender,category,body) values(me,category_in,btrim(body_in));
end $$;

create or replace function public.cl_set_state(ticket uuid,next_state text) returns void language plpgsql security definer set search_path=''
as $$ begin
 if not public.cl_is_owner() then raise insufficient_privilege; end if;
 update app_private.support_queue set state=next_state,changed=now() where id=ticket and removed_at is null;
 if not found then raise exception 'Missing ticket'; end if;
end $$;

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
 select (select jsonb_build_object('expires',expires,'reason',reason) from app_private.restrictions where member=u.id and (expires is null or expires>now())) as restriction,u.id,u.email,u.created_at as created,u.last_sign_in_at as login,u.email_confirmed_at is not null as verified,
 p.username,p.display_name as name,p.is_private as private,a.seen,a.seen>=now()-interval '2 minutes' as online
 from auth.users u left join public.profiles p on p.user_id=u.id left join app_private.member_activity a on a.id=u.id
 where u.deleted_at is null and strpos(lower(concat_ws(' ',p.username,p.display_name,u.email,u.id)),needle)>0
 and case filter_in when 'restricted' then exists(select from app_private.restrictions where member=u.id and (expires is null or expires>now())) when 'online' then a.seen>=now()-interval '2 minutes' when 'unverified' then u.email_confirmed_at is null when 'recent' then u.created_at>=now()-interval '1 day' else true end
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
