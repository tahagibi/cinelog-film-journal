-- Five private prior versions per film review; no historical photos or public access.
create table public.review_versions (
  version_id bigint generated always as identity primary key,
  review uuid not null references public.reviews(id) on delete cascade,
  changed timestamptz not null default clock_timestamp(),
  body text not null,
  spoiler boolean not null,
  rating numeric not null
);
create index review_versions_review_changed_idx on public.review_versions(review, changed desc, version_id desc);
alter table public.review_versions enable row level security;
revoke all on public.review_versions from public, anon, authenticated;
grant select on public.review_versions to authenticated;
create policy read_own_review_versions on public.review_versions for select to authenticated
using ((select public.cl_allowed()) and exists (
  select 1 from public.reviews r where r.id = review and r.user_id = (select auth.uid())
));

create function cinelog_internal.capture_review_version() returns trigger language plpgsql
security definer set search_path = '' as $$
begin
  if (old.body, old.contains_spoilers, old.rating) is distinct from (new.body, new.contains_spoilers, new.rating) then
    insert into public.review_versions(review, body, spoiler, rating)
    values(old.id, old.body, old.contains_spoilers, old.rating);
    delete from public.review_versions
      where review = old.id and version_id not in (
        select version_id from public.review_versions where review = old.id
        order by changed desc, version_id desc limit 5
      );
  end if;
  return new;
end;
$$;
revoke all on function cinelog_internal.capture_review_version() from public, anon, authenticated, service_role;
create trigger capture_review_version after update of body, contains_spoilers, rating on public.reviews
for each row execute function cinelog_internal.capture_review_version();

-- Subscription is scoped to a member's accepted follow relationship.
create table public.review_alerts (
  member uuid not null default auth.uid(),
  author uuid not null,
  subscribed_at timestamptz not null default clock_timestamp(),
  primary key(member, author),
  foreign key (member, author) references public.follows(follower_id, following_id) on delete cascade
);
alter table public.review_alerts enable row level security;
revoke all on public.review_alerts from public, anon, authenticated;
grant select, delete on public.review_alerts to authenticated;
grant insert(author) on public.review_alerts to authenticated;
create policy read_own_review_alerts on public.review_alerts for select to authenticated
using (member = (select auth.uid()) and (select public.cl_allowed()));
create policy delete_own_review_alerts on public.review_alerts for delete to authenticated
using (member = (select auth.uid()) and (select public.cl_allowed()));
create policy insert_own_review_alerts on public.review_alerts for insert to authenticated
with check (member = (select auth.uid()) and (select public.cl_allowed()) and exists (
  select 1 from public.follows f
  where f.follower_id = member and f.following_id = author and f.status = 'accepted'
));

-- Invoker rights intentionally preserve existing review, follow, private-account and moderation RLS.
create function public.cl_review_alerts() returns table(id uuid,user_id uuid,created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select r.id, r.user_id, r.created_at
  from public.review_alerts a
  join public.follows f on f.follower_id = a.member and f.following_id = a.author and f.status = 'accepted'
  join public.reviews r on r.user_id = a.author and r.created_at >= greatest(a.subscribed_at, f.created_at)
  where a.member = (select auth.uid())
  order by r.created_at desc, r.id limit 100
$$;
revoke all on function public.cl_review_alerts() from public, anon;
grant execute on function public.cl_review_alerts() to authenticated;

-- Keep the existing account-scoped history recording path and permit the new event kind.
create or replace function cinelog_internal.cl_history_save(batch jsonb)
returns void language plpgsql security definer set search_path = '' as $function$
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
 ('follow','accepted','like','comment','reply','repost','quote','mention','helpful','new_review')
 and (e.post is null or e.post ~ '^[a-fA-F0-9-]{36}_[a-fA-F0-9-]{36}$')))
 order by e.id
 on conflict(member,event_id) do update set seen=prior.seen or excluded.seen,removed=prior.removed or excluded.removed,
 actor=case when excluded.removed then null else prior.actor end,
 kind=case when excluded.removed then null else prior.kind end,
 created=case when excluded.removed then null else prior.created end,
 review=case when excluded.removed then null else prior.review end,
 post=case when excluded.removed then null else prior.post end
 where (excluded.seen and not prior.seen) or (excluded.removed and not prior.removed);
end $function$;
notify pgrst, 'reload schema';
