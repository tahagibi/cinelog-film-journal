-- Independent CineLog. Return only coarse labels and dates, never IPs, tokens or session IDs.
create function cinelog_internal.my_sessions()
returns table (is_current boolean, platform text, browser text, started timestamptz, refreshed timestamptz)
language sql stable security definer set search_path = '' as $$
  with viewer as (
    select auth.uid() as uid, (auth.jwt()->>'session_id')::uuid as sid
  )
  select s.id=v.sid,
    case
      when s.user_agent ~* 'iPad' then 'iPad'
      when s.user_agent ~* 'iPhone|iPod' then 'iPhone'
      when s.user_agent ~* 'Android' then 'Android'
      when s.user_agent ~* 'Windows' then 'Windows'
      when s.user_agent ~* 'CrOS' then 'ChromeOS'
      when s.user_agent ~* 'Macintosh|Mac OS X' then 'macOS'
      when s.user_agent ~* 'Linux' then 'Linux'
      else 'unknown' end,
    case
      when s.user_agent ~* 'SamsungBrowser/' then 'Samsung Internet'
      when s.user_agent ~* 'Edg(A|iOS|e)?/' then 'Edge'
      when s.user_agent ~* 'OPR/|Opera/' then 'Opera'
      when s.user_agent ~* 'Firefox/|FxiOS/' then 'Firefox'
      when s.user_agent ~* 'Chrome/|CriOS/' then 'Chrome'
      when s.user_agent ~* 'Safari/' then 'Safari'
      else 'unknown' end,
    s.created_at, s.refreshed_at at time zone 'UTC'
  from viewer v join auth.sessions s on s.user_id=v.uid
  where v.uid is not null and v.sid is not null
    and (s.not_after is null or s.not_after>now())
    and exists(select from auth.sessions current_session_row
      where current_session_row.id=v.sid and current_session_row.user_id=v.uid
      and (current_session_row.not_after is null or current_session_row.not_after>now()))
  order by 1 desc, coalesce(s.refreshed_at at time zone 'UTC',s.created_at) desc, s.id
$$;
revoke all on function cinelog_internal.my_sessions() from public,anon,authenticated;
grant execute on function cinelog_internal.my_sessions() to authenticated;
create function public.cl_my_sessions()
returns table (is_current boolean, platform text, browser text, started timestamptz, refreshed timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from cinelog_internal.my_sessions()
$$;
revoke all on function public.cl_my_sessions() from public, anon, authenticated;
grant execute on function public.cl_my_sessions() to authenticated;
notify pgrst,'reload schema';
