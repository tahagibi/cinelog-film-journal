-- Do not grant broader access to the follows table. Expose accepted links only.
create function public.profile_connections(owner_id uuid, incoming boolean, search_term text default '', page_number integer default 0)
returns table(user_id uuid, username text, display_name text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.user_id,p.username::text,p.display_name::text,p.avatar_url::text
  from public.follows f
  join public.profiles p on p.user_id=case when incoming then f.follower_id else f.following_id end
  where (select public.cl_allowed())
    and owner_id in (select app_private.visible_owner_ids())
    and public.cl_member_visible(owner_id)
    and f.status='accepted'
    and case when incoming then f.following_id else f.follower_id end=owner_id
    and p.user_id not in (select app_private.blocked_peers())
    and public.cl_member_visible(p.user_id)
    and (coalesce(trim(search_term),'')='' or
      strpos(lower(translate(p.username::text || ' ' || p.display_name::text,'İı','Ii')),
             lower(translate(left(trim(search_term),60),'İı','Ii'))) > 0)
  order by f.created_at desc,p.user_id
  limit 31 offset greatest(page_number,0)::bigint*30;
$$;
revoke all on function public.profile_connections(uuid,boolean,text,integer) from public,anon;
grant execute on function public.profile_connections(uuid,boolean,text,integer) to authenticated;
