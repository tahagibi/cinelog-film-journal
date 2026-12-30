-- Preview the same 30-day window as cl_catalog, independent of pagination.
create function public.cl_empty_trash(expected_in text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  snapshot jsonb;
  version_key text;
  total integer;
  paths jsonb;
begin
  if public.cl_is_owner() is not true then raise insufficient_privilege; end if;
  if expected_in is not null then
    lock table app_private.hidden_content in share row exclusive mode;
  end if;
  select coalesce(jsonb_agg(jsonb_build_array(kind,ref,stamp) order by kind,ref),'[]'::jsonb)
  into snapshot from (
    select h.kind,h.item::text as ref,extract(epoch from h.removed) as stamp
    from app_private.hidden_content h
    where h.removed>now()-interval '30 days' and (
      (h.kind='review' and exists(select from public.reviews where id=h.item))
      or (h.kind='comment' and exists(select from public.review_comments where id=h.item)))
    union all
    select 'post',name,extract(epoch from created_at) from storage.objects
    where bucket_id='cinelog-text-v1' and case
      when name ~ '^bin/[0-9]{13}/(posts/[a-f0-9-]{36}_[a-f0-9-]{36}|actions/[a-f0-9-]{36}_[a-f0-9-]{36}/[a-f0-9-]{36}_[a-f0-9-]{36})$'
      then to_timestamp(split_part(name,'/',2)::bigint/1000.0)>now()-interval '30 days'
      else false end
  ) items;
  total:=jsonb_array_length(snapshot);
  version_key:=md5(snapshot::text);
  if expected_in is null then
    return jsonb_build_object('count',total,'version',version_key);
  end if;
  if expected_in<>version_key or total=0 then raise exception 'Trash changed';end if;
  select coalesce(jsonb_agg(entry->>1),'[]'::jsonb) into paths
    from jsonb_array_elements(snapshot) entry where entry->>0='post';
  delete from public.review_comments c using jsonb_array_elements(snapshot) e
    where e->>0='comment' and c.id::text=e->>1;
  delete from public.reviews r using jsonb_array_elements(snapshot) e
    where e->>0='review' and r.id::text=e->>1;
  delete from app_private.hidden_content h using jsonb_array_elements(snapshot) e
    where h.kind=e->>0 and h.item::text=e->>1;
  delete from app_private.official_posts o using jsonb_array_elements_text(paths) p(path)
    where split_part(path,'/',3)='posts' and o.post=split_part(path,'/',4);
  insert into app_private.mod_history(actor,operation,reason)
    values(auth.uid(),'empty_trash',total::text);
  return jsonb_build_object('paths',paths);
end $$;
revoke all on function public.cl_empty_trash(text) from public,anon;
grant execute on function public.cl_empty_trash(text) to authenticated;
