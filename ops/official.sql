-- A profile without an Auth login. Posting is restricted to the owner's server action.
insert into public.profiles(user_id,username,display_name,avatar_url,bio,is_private)
values('13c9202c-f14d-41ec-9a27-cc699b2b1182','cinelog','CineLog','/favicon.svg','CineLog’un resmî hesabı. Yenilikler ve duyurular burada.',false);
create unique index cinelog_reserved_name on public.profiles ((lower(regexp_replace(display_name,'[^a-zA-Z0-9]','','g'))))
 where lower(regexp_replace(display_name,'[^a-zA-Z0-9]','','g'))='cinelog';
create table app_private.official_posts(
 post text primary key check(post ~ '^13c9202c-f14d-41ec-9a27-cc699b2b1182_[a-f0-9-]{36}$'),
 preview text not null,posted timestamptz default now(), pinned_until timestamptz, notify boolean not null
);
create table app_private.official_seen(member uuid primary key references auth.users on delete cascade, seen timestamptz not null);
create table app_private.hidden_content(item uuid primary key, kind text not null, removed timestamptz not null default now());
alter table app_private.official_posts enable row level security;
alter table app_private.official_seen enable row level security;
alter table app_private.hidden_content enable row level security;
revoke all on app_private.official_posts,app_private.official_seen,app_private.hidden_content from public,anon,authenticated;

create function public.cl_visible(item_in uuid) returns boolean stable language sql security definer set search_path=''
as $$select not exists(select from app_private.hidden_content where item=item_in)$$;
revoke execute on function public.cl_visible(uuid) from public,anon;
grant execute on function public.cl_visible(uuid) to authenticated;
create policy review_moderation on public.reviews as restrictive to authenticated using(public.cl_visible(id)) with check(public.cl_visible(id));
create policy comment_moderation on public.review_comments as restrictive to authenticated using(public.cl_visible(id) and public.cl_visible(review_id)) with check(public.cl_visible(id) and public.cl_visible(review_id));

create function public.cl_register_post(post_in text,preview_in text,days_in integer,notify_in boolean) returns void language plpgsql security definer set search_path=''
as $$begin
 if not public.cl_is_owner() then raise insufficient_privilege;end if;
 if days_in not in(-1,0,1,3,7) or not exists(select from storage.objects where bucket_id='cinelog-text-v1' and name='posts/'||post_in) then raise exception 'Invalid post';end if;
 perform pg_advisory_xact_lock(713981223);
 if days_in<>0 then update app_private.official_posts set pinned_until=null where pinned_until is not null;end if;
 insert into app_private.official_posts(post,preview,pinned_until,notify) values(post_in,left(preview_in,130),case when days_in=-1 then 'infinity'::timestamptz when days_in>0 then now()+make_interval(days=>days_in) end,notify_in);
 insert into app_private.mod_history(actor,operation,reason) values(auth.uid(),'official_post',post_in);
end $$;
create function public.cl_unpin(post_in text) returns void language plpgsql security definer set search_path=''
as $$begin
 if not public.cl_is_owner() then raise insufficient_privilege;end if;
 update app_private.official_posts set pinned_until=null where post=post_in;
end $$;
create function public.cl_read_official(through_time timestamptz) returns void language plpgsql security definer set search_path=''
as $$begin
 if not public.cl_allowed() then raise insufficient_privilege;end if;
 insert into app_private.official_seen as s values(auth.uid(),least(through_time,now())) on conflict(member) do update set seen=greatest(s.seen,excluded.seen);
end $$;
alter function public.cl_board() rename to cl_system_board;
revoke execute on function public.cl_system_board() from public,anon,authenticated;
create function public.cl_board() returns jsonb language plpgsql stable security definer set search_path=''
as $$declare b jsonb:=public.cl_system_board();begin
 if not public.cl_allowed() then return b;end if;
 return b||jsonb_build_object('pinned',(select post from app_private.official_posts where pinned_until>now() order by posted desc limit 1),
 'official',coalesce((select jsonb_agg(to_jsonb(t) order by t.posted desc) from (
 select post,preview,posted,posted>coalesce((select seen from app_private.official_seen where member=auth.uid()),'-infinity'::timestamptz) as unread
 from app_private.official_posts where notify order by posted desc limit 50)t),'[]'::jsonb));
end $$;

-- The target is resolved from existing public content or validated storage keys only.
create function public.cl_moderate(kind_in text,ref_in text,reply_in text,restore_in boolean) returns void language plpgsql security definer set search_path=''
as $$declare uid uuid;begin
 if not public.cl_is_owner() then raise insufficient_privilege;end if;
 case kind_in
 when 'review','comment' then
 uid:=ref_in::uuid;
 if restore_in then
 delete from app_private.hidden_content where item=uid and kind=kind_in and removed>now()-interval '30 days';
 if not found then raise exception 'Expired';end if;
 else
 if (kind_in='review' and not exists(select from public.reviews where id=uid)) or (kind_in='comment' and not exists(select from public.review_comments where id=uid)) then raise exception 'Missing item';end if;
 insert into app_private.hidden_content(item,kind) values(uid,kind_in);
 end if;
 when 'post' then
 if reply_in is null and not restore_in then update app_private.official_posts set pinned_until=null,notify=false where post=ref_in;end if;
 else raise exception 'Unsupported';end case;
 if not restore_in then
 update app_private.support_queue set removed_at=now(),changed=now(),state='resolved' where category='report' and subject->>'kind'=kind_in and subject->>'id'=ref_in and (subject->>'reply') is not distinct from reply_in and removed_at is null;
 end if;
 insert into app_private.mod_history(actor,operation,reason) values(auth.uid(),case when restore_in then 'restore' else 'trash' end,concat_ws('/',kind_in,ref_in,reply_in));
end $$;

create function public.cl_catalog(mode_in text,offset_in integer) returns jsonb language plpgsql stable security definer set search_path=''
as $$begin
 if not public.cl_is_owner() then raise insufficient_privilege;end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
 with stored as (
 select name,created_at,regexp_replace(name,'^bin/[0-9]{13}/','') as path,case when name like 'bin/%' then to_timestamp(split_part(name,'/',2)::bigint/1000.0) end as removed
 from storage.objects where bucket_id='cinelog-text-v1' and name ~ '^(bin/[0-9]{13}/)?(posts/[a-f0-9-]{36}_[a-f0-9-]{36}|actions/[a-f0-9-]{36}_[a-f0-9-]{36}/[a-f0-9-]{36}_[a-f0-9-]{36})$'
 ), contents as (
 select 'review' as kind,r.id::text as ref,null::text as reply,r.user_id as author,r.body,r.created_at as created,h.removed,null::text as path from public.reviews r left join app_private.hidden_content h on h.item=r.id
 union all select 'comment',c.id::text,null,c.user_id,c.body,c.created_at,h.removed,null from public.review_comments c left join app_private.hidden_content h on h.item=c.id
 union all select 'post',split_part(path,'/',2),nullif(split_part(split_part(path,'/',3),'_',2),''),split_part(regexp_replace(path,'^.*/',''),'_',1)::uuid,null,created_at,removed,name from stored
 )
 select c.*,p.username,coalesce(o.pinned_until>now(),false) as pinned
 from contents c left join public.profiles p on p.user_id=c.author left join app_private.official_posts o on o.post=c.ref and c.reply is null
 where case mode_in when 'bin' then c.removed>now()-interval '30 days' when 'official' then c.author='13c9202c-f14d-41ec-9a27-cc699b2b1182' and c.removed is null else c.removed is null end
 order by coalesce(c.removed,c.created) desc,c.ref,c.reply limit 21 offset greatest(0,offset_in)
 )q),'[]'::jsonb);
end $$;

-- Keep private chat moderation separate. Public content uses the reversible path.
create or replace function public.cl_removal(ticket uuid) returns jsonb language plpgsql security definer set search_path=''
as $$declare r app_private.support_queue;begin
 if not public.cl_is_owner() then raise insufficient_privilege;end if;
 select * into strict r from app_private.support_queue where id=ticket and category='report' and removed_at is null and subject->>'kind'='message';
 return jsonb_build_object('subject',r.subject,'author',r.target_user);
end $$;
revoke execute on function public.cl_register_post(text,text,integer,boolean),public.cl_unpin(text),public.cl_read_official(timestamptz),public.cl_board(),public.cl_moderate(text,text,text,boolean),public.cl_catalog(text,integer) from public,anon;
grant execute on function public.cl_register_post(text,text,integer,boolean),public.cl_unpin(text),public.cl_read_official(timestamptz),public.cl_board(),public.cl_moderate(text,text,text,boolean),public.cl_catalog(text,integer) to authenticated;
