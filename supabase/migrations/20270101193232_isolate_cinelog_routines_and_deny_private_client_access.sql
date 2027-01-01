-- Keep the REST signatures, but isolate privileged implementations from the API schema.
create schema cinelog_internal;
revoke all on schema cinelog_internal from public, anon, authenticated, service_role;
grant usage on schema cinelog_internal to authenticated, service_role;
do $m$
declare f record; args text; ident text; n int := 0; tab text;
begin
  foreach tab in array array['account_cleanup','account_pauses','active_dates','activity_start','broadcast_reads','broadcasts','bulletins','console_owner','dismissals','hidden_content','member_activity','member_badges','mod_history','notification_history','official_posts','official_seen','pending_identity_import','restrictions','support_queue'] loop
    execute format('create policy deny_direct_client_access on app_private.%I as restrictive for all to anon, authenticated using (false) with check (false)',tab);
  end loop;
  for f in select p.*, pg_get_function_arguments(p.oid) decl, pg_get_function_result(p.oid) result,
    oidvectortypes(p.proargtypes) types
    from pg_proc p where pronamespace='public'::regnamespace and prosecdef
    and proconfig = array['search_path=""'] and pg_get_userbyid(proowner)='postgres'
    and proname in ('cl_set_state','cl_is_owner','cl_ping','profile_counts','cl_feedback','suggested_profiles','cl_allowed','cl_removal','cl_restrict','cl_notice','cl_broadcast','cl_read_broadcasts','cl_console','cl_visible','cl_register_post','cl_badge','cl_badge_seen','cl_catalog','cl_unpin','cl_read_official','cl_moderate','cl_empty_trash','cl_member_visible','cl_board','cl_history_page','profile_connections','cl_history_save','cl_management') and not has_function_privilege('anon',p.oid,'execute')
    and has_function_privilege('authenticated',p.oid,'execute')
  loop
    ident := format('%I(%s)',f.proname,f.types);
    select coalesce(string_agg('$'||i,', ' order by i),'') into args from generate_series(1,f.pronargs) i;
    execute 'alter function public.'||ident||' set schema cinelog_internal';
    execute format('create function public.%I(%s) returns %s language sql security invoker %s set search_path = %L as %L',
      f.proname,f.decl,f.result,case f.provolatile when 's' then 'stable' when 'i' then 'immutable' else 'volatile' end,'',
      format('select %scinelog_internal.%I(%s)',case when f.proretset then '* from ' else '' end,f.proname,args));
    execute 'revoke all on function public.'||ident||' from public, anon';
    execute 'grant execute on function public.'||ident||' to authenticated, service_role';
    if has_function_privilege('anon','public.'||ident,'execute') or not has_function_privilege('authenticated','public.'||ident,'execute') then raise exception 'Unexpected privileges'; end if;
    n := n+1;
  end loop;
  if n <> 28 then raise exception 'Unexpected routine count %',n; end if;
end $m$;
notify pgrst, 'reload schema';
