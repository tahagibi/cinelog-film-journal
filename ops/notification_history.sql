-- Only the authenticated owner's references. No names, photos, messages or comment bodies.
create table app_private.notification_history (
  member uuid not null references auth.users(id) on delete cascade,
  event_id text not null check(length(event_id) between 1 and 384),
  seq bigint generated always as identity,
  actor uuid, kind text, created timestamptz, review uuid, post text,
  seen boolean not null default false, removed boolean not null default false,
  primary key(member,event_id)
);
create index notification_history_cursor on app_private.notification_history(member,seq);
alter table app_private.notification_history enable row level security;
revoke all on app_private.notification_history from public,anon,authenticated;

create function public.cl_history_page(after_seq bigint default 0)
returns table(cursor_id bigint,id text, actor uuid, kind text, created timestamptz, review uuid, post text, seen boolean, removed boolean)
language sql stable security definer set search_path='' as $$
 select h.seq,h.event_id,h.actor,h.kind,h.created,h.review,h.post,h.seen,h.removed
 from app_private.notification_history h
 where h.member=(select auth.uid()) and (select public.cl_allowed()) and h.seq>after_seq
 order by h.seq limit 500
$$;

create function public.cl_history_save(batch jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid();
begin
 if owner_id is null or not public.cl_allowed() or jsonb_array_length(batch)>200 then
   raise exception 'Invalid history batch';
 end if;
 insert into app_private.notification_history as prior
 (member,event_id,actor,kind,created,review,post,seen,removed)
 select owner_id,e.id,e.actor,e.kind,e.created,e.review,e.post,coalesce(e.seen,false),coalesce(e.removed,false)
 from jsonb_to_recordset(batch) as e(id text,actor uuid,kind text,created timestamptz,review uuid,post text,seen boolean,removed boolean)
 where e.id ~ '^[a-zA-Z0-9:._+-]+$' and
 (e.removed or (e.actor is not null and e.created is not null and e.kind in
 ('follow','accepted','like','comment','reply','repost','quote','mention','helpful')
 and (e.post is null or e.post ~ '^[a-fA-F0-9-]{36}_[a-fA-F0-9-]{36}$')))
 order by e.id
 on conflict(member,event_id) do update set seen=prior.seen or excluded.seen,removed=prior.removed or excluded.removed,
 actor=case when excluded.removed then null else prior.actor end,
 kind=case when excluded.removed then null else prior.kind end,
 created=case when excluded.removed then null else prior.created end,
 review=case when excluded.removed then null else prior.review end,
 post=case when excluded.removed then null else prior.post end
 where (excluded.seen and not prior.seen) or (excluded.removed and not prior.removed);
end $$;
revoke all on function public.cl_history_page(bigint),public.cl_history_save(jsonb) from public,anon;
grant execute on function public.cl_history_page(bigint),public.cl_history_save(jsonb) to authenticated;
