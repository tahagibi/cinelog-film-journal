-- Membership lifecycle. Only the reauthenticated server can change a pause.
create table app_private.account_pauses (
 member uuid primary key references auth.users(id) on delete cascade,
 paused_at timestamptz not null default now()
);
create table app_private.account_cleanup (member uuid primary key,queued_at timestamptz not null default now());
alter table app_private.account_pauses enable row level security;
alter table app_private.account_cleanup enable row level security;
revoke all on app_private.account_pauses,app_private.account_cleanup from public,anon,authenticated;

create function public.cl_member_visible(subject uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select from app_private.account_pauses where member=subject)
$$;
revoke all on function public.cl_member_visible(uuid) from public,anon;
grant execute on function public.cl_member_visible(uuid) to authenticated;

create or replace function public.cl_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users where id=auth.uid() and deleted_at is null)
 and public.cl_member_visible(auth.uid())
 and not exists(select from app_private.restrictions where member=auth.uid() and (expires is null or expires>now()))
$$;

do $$declare tbl text;begin
 foreach tbl in array array['profiles','user_films','reviews','review_comments','review_likes','review_ratings','like_settings'] loop
 execute format('create policy visible_member on public.%I as restrictive for select to authenticated using(public.cl_member_visible(user_id))',tbl);
 end loop;
end $$;
create policy visible_member on public.follows as restrictive for select to authenticated
 using(public.cl_member_visible(follower_id) and public.cl_member_visible(following_id));

create or replace function public.suggested_profiles(lim integer default 6)
 returns table(user_id uuid,username text,display_name text,avatar_url text,bio text,is_private boolean,review_count integer,follower_count integer)
 language sql stable security definer set search_path='' as $$
 select p.user_id,p.username,p.display_name,p.avatar_url,p.bio,p.is_private,
 case when not p.is_private then (select count(*) from public.reviews r where r.user_id=p.user_id)::int end,
 case when not p.is_private then (select count(*) from public.follows f where f.following_id=p.user_id and f.status='accepted' and public.cl_member_visible(f.follower_id))::int end
 from public.profiles p where p.user_id<>(select auth.uid()) and (select public.cl_allowed()) and public.cl_member_visible(p.user_id)
 and p.user_id not in (select app_private.blocked_peers())
 and not exists(select from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=p.user_id)
 order by 7 desc nulls last,8 desc nulls last,p.created_at limit least(greatest(lim,1),30)
$$;
create or replace function public.profile_counts(target uuid) returns table(followers integer,following integer)
 language sql stable security definer set search_path='' as $$
 with live as (
 select f.follower_id,f.following_id from public.follows f
 where f.status='accepted' and (f.follower_id=target or f.following_id=target)
 and public.cl_member_visible(f.follower_id) and public.cl_member_visible(f.following_id)
 and not exists(select from public.blocks b where (b.blocker_id=f.follower_id and b.blocked_id=f.following_id)
 or (b.blocker_id=f.following_id and b.blocked_id=f.follower_id)))
 select case when v.ok then (select count(*) from live where following_id=target)::int end,
 case when v.ok then (select count(*) from live where follower_id=target)::int end
 from (select public.cl_allowed() and public.cl_member_visible(target) and app_private.can_view(target) as ok)v
$$;

create or replace function public.cl_board() returns jsonb language plpgsql stable security definer set search_path=''
as $$declare b jsonb;begin
 if not public.cl_member_visible(auth.uid()) then return jsonb_build_object('blocked',true,'frozen',true); end if;
 b:=public.cl_badge_board();
 if not public.cl_allowed() then return b;end if;
 return b||jsonb_build_object('broadcasts',coalesce((select jsonb_agg(to_jsonb(t) order by t.posted desc) from (
 select n.id,n.body,n.posted,r.member is null as unread from app_private.broadcasts n
 join auth.users u on u.id=auth.uid() and n.posted>=u.created_at
 left join app_private.broadcast_reads r on r.message=n.id and r.member=u.id
 order by n.posted desc limit 50)t),'[]'::jsonb));
end $$;

create function public.cl_account_pause(member_in uuid,paused_in boolean) returns void
 language plpgsql security definer set search_path='' as $$
begin
 if paused_in is null or member_in='13c9202c-f14d-41ec-9a27-cc699b2b1182' or exists(select from app_private.console_owner where id=member_in)
 then raise exception 'Protected account'; end if;
 if paused_in then
 insert into app_private.account_pauses(member) values(member_in) on conflict do nothing;
 else
 delete from app_private.account_pauses where member=member_in;
 end if;
end $$;
revoke all on function public.cl_account_pause(uuid,boolean) from public,anon,authenticated;
grant execute on function public.cl_account_pause(uuid,boolean) to service_role;

-- Auth and relational deletion commit together. Storage is removed via the Storage API.
create function app_private.remove_member_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.id='13c9202c-f14d-41ec-9a27-cc699b2b1182' or exists(select from app_private.console_owner where id=old.id)
 then raise exception 'Protected account';end if;
 delete from public.profiles where user_id=old.id;
 insert into app_private.account_cleanup(member) values(old.id) on conflict do nothing;
 return old;
end $$;
revoke all on function app_private.remove_member_profile() from public,anon,authenticated;
create trigger cinelog_remove_profile before delete on auth.users for each row execute function app_private.remove_member_profile();

-- Select only exact member-owned paths. Never delete shared room snapshots.
create function public.cl_cleanup_batch() returns table(bucket text,path text)
 language plpgsql security definer set search_path='' as $$
declare uid uuid;u text;
begin
 select member into uid from app_private.account_cleanup order by queued_at limit 1;
 if uid is null then return;end if;
 u:=uid::text;
 return query select o.bucket_id,o.name from storage.objects o where
 (o.bucket_id='cinelog-text-v1' and (
 o.name ~ ('^posts/'||u||'_') or o.name ~ ('^actions/'||u||'_') or
 o.name ~ ('^actions/[^/]+/('||u||'_|(like|ballot)_'||u||'$)') or
 o.name ~ ('^reposts/'||u||'[.]') or o.name ~ ('^receipts/'||u||'/')))
 or (o.bucket_id='cinelog-post-media-v1' and (o.name in ('profile/'||u,'private-backups/'||u) or o.name ~ ('^'||u||'_')))
 or (o.bucket_id='cinelog-private-chats-v1' and o.name ~ ('^(library|showcases|preferences|inbox)/'||u||'/'))
 limit 100;
 if not found then delete from app_private.account_cleanup where member=uid;end if;
end $$;
revoke all on function public.cl_cleanup_batch() from public,anon,authenticated;
grant execute on function public.cl_cleanup_batch() to service_role;
