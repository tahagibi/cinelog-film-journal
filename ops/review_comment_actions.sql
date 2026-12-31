-- Keep review visibility, moderation and account restrictions on all comment actions.
grant update(body) on public.review_comments to authenticated;
create policy edit_own_review_comment on public.review_comments for update to authenticated
using (user_id = (select auth.uid()) and review_id in (select id from public.reviews))
with check (user_id = (select auth.uid()) and length(btrim(body)) between 1 and 2000);

create table public.review_comment_likes (
  comment_id uuid not null references public.review_comments(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (comment_id, user_id)
);
create index review_comment_likes_user on public.review_comment_likes(user_id);
alter table public.review_comment_likes enable row level security;
revoke all on public.review_comment_likes from anon, authenticated, public;
grant select, insert(comment_id), delete on public.review_comment_likes to authenticated;
create policy visible_comment_reactions on public.review_comment_likes for select to authenticated
using (comment_id in (select id from public.review_comments) and public.cl_member_visible(user_id)
 and user_id not in (select app_private.blocked_peers()));
create policy like_visible_comment on public.review_comment_likes for insert to authenticated
with check (user_id = (select auth.uid()) and comment_id in (select id from public.review_comments));
create policy unlike_own_reaction on public.review_comment_likes for delete to authenticated
using (user_id = (select auth.uid()));

create function public.review_comment_counts(ids uuid[])
returns table (comment_id uuid, total bigint, liked boolean)
language sql stable security invoker set search_path = '' as $$
  select l.comment_id, count(*), bool_or(l.user_id = (select auth.uid()))
  from public.review_comment_likes l where l.comment_id = any(ids)
  group by l.comment_id
$$;
revoke all on function public.review_comment_counts(uuid[]) from public, anon;
grant execute on function public.review_comment_counts(uuid[]) to authenticated;
