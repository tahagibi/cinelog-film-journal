-- Only independent CineLog. Preserve any existing API hook.
create function cinelog_internal.require_factor() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.role()='authenticated' and coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    and exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
 then raise insufficient_privilege using message='Second factor required';
 end if;
end $$;
revoke all on function cinelog_internal.require_factor() from public,anon,authenticated;
grant execute on function cinelog_internal.require_factor() to authenticated;
create function public.cl_session_ready() returns boolean language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.role()='authenticated' then
   perform cinelog_internal.require_factor();
   return auth.uid() is not null;
 end if;
 return false;
end $$;
revoke all on function public.cl_session_ready() from public,anon,authenticated;
grant execute on function public.cl_session_ready() to authenticated;
-- API calls by other roles keep their existing behavior.
create function public.cl_api_gate() returns void language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.role()='authenticated' then perform cinelog_internal.require_factor(); end if;
end $$;
revoke all on function public.cl_api_gate() from public;
grant execute on function public.cl_api_gate() to anon,authenticated,service_role;
do $$ begin
 if exists(select from pg_db_role_setting where setrole='authenticator'::regrole and array_to_string(setconfig,',') like '%pgrst.db_pre_request%')
 then raise exception 'Existing API hook'; end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.cl_api_gate';
notify pgrst,'reload schema';
notify pgrst,'reload config';
