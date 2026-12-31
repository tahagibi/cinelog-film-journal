alter table public.user_films add column watchlist_added_at timestamptz;
-- Earlier entries do not have a separate watchlist event.
update public.user_films set watchlist_added_at=created_at where on_watchlist;
create function public.track_watchlist_entry() returns trigger
language plpgsql set search_path='' as $$
begin
  if not new.on_watchlist then
    new.watchlist_added_at := null;
  elsif tg_op='INSERT' or not old.on_watchlist then
    new.watchlist_added_at := clock_timestamp();
  else
    new.watchlist_added_at := old.watchlist_added_at;
  end if;
  return new;
end;
$$;
revoke execute on function public.track_watchlist_entry() from public, anon, authenticated;
create trigger track_watchlist_entry before insert or update on public.user_films
for each row execute function public.track_watchlist_entry();
