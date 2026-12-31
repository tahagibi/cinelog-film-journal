-- Hide replies whose parent is no longer live, before pagination.
-- No object removal. Restoring a parent makes its retained replies visible again.
CREATE OR REPLACE FUNCTION public.cl_catalog(mode_in text, offset_in integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if not public.cl_is_owner() then raise insufficient_privilege;end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
 with stored as (
 select name,created_at,regexp_replace(name,'^bin/[0-9]{13}/','') as path,case when name like 'bin/%' then to_timestamp(split_part(name,'/',2)::bigint/1000.0) end as removed
 from storage.objects where bucket_id='cinelog-text-v1' and name ~ '^(bin/[0-9]{13}/)?(posts/[a-f0-9-]{36}_[a-f0-9-]{36}|actions/[a-f0-9-]{36}_[a-f0-9-]{36}/[a-f0-9-]{36}_[a-f0-9-]{36})$'
 ), contents as (
 select 'review' as kind,r.id::text as ref,null::text as reply,r.user_id as author,r.body,r.created_at as created,h.removed,null::text as path from public.reviews r left join app_private.hidden_content h on h.item=r.id
 union all select 'comment',c.id::text,null,c.user_id,c.body,c.created_at,h.removed,null from public.review_comments c left join app_private.hidden_content h on h.item=c.id
 where h.removed is not null or exists (
   select 1 from public.reviews parent where parent.id=c.review_id
     and not exists (select 1 from app_private.hidden_content hidden where hidden.item=parent.id)
 )
 union all select 'post',split_part(path,'/',2),nullif(split_part(split_part(path,'/',3),'_',2),''),split_part(regexp_replace(path,'^.*/',''),'_',1)::uuid,null,created_at,removed,name from stored s
 where s.removed is not null or s.path like 'posts/%' or exists (
   select 1 from storage.objects parent where parent.bucket_id='cinelog-text-v1'
     and parent.name='posts/'||split_part(s.path,'/',2)
 )
 )
 select c.*,p.username,coalesce(o.pinned_until>now(),false) as pinned
 from contents c left join public.profiles p on p.user_id=c.author left join app_private.official_posts o on o.post=c.ref and c.reply is null
 where case mode_in when 'bin' then c.removed>now()-interval '30 days' when 'official' then c.author='13c9202c-f14d-41ec-9a27-cc699b2b1182' and c.removed is null else c.removed is null end
 order by coalesce(c.removed,c.created) desc,c.ref,c.reply limit 21 offset greatest(0,offset_in)
 )q),'[]'::jsonb);
end $function$;
