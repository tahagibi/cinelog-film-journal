create table public.movie_release_reminders (
  member uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tmdb_id bigint not null check (tmdb_id between 1 and 9999999999),
  title text not null check (char_length(title) between 1 and 400),
  release_on date,
  lead_days smallint not null check (lead_days in (0, 1, 7)),
  checked_at timestamptz not null default now(),
  check_ok boolean not null default true,
  triggered_at timestamptz,
  read_at timestamptz,
  primary key (member, tmdb_id),
  check (read_at is null or triggered_at is not null)
);
alter table public.movie_release_reminders enable row level security;
revoke all on public.movie_release_reminders from public, anon, authenticated;
grant select, insert, update, delete on public.movie_release_reminders to authenticated;
create policy "Members select own release reminders" on public.movie_release_reminders
  for select to authenticated using (member = (select auth.uid()) and (select public.cl_allowed()));
create policy "Members insert own release reminders" on public.movie_release_reminders
  for insert to authenticated with check (member = (select auth.uid()) and (select public.cl_allowed()));
create policy "Members update own release reminders" on public.movie_release_reminders
  for update to authenticated using (member = (select auth.uid()) and (select public.cl_allowed()))
  with check (member = (select auth.uid()) and (select public.cl_allowed()));
create policy "Members delete own release reminders" on public.movie_release_reminders
  for delete to authenticated using (member = (select auth.uid()) and (select public.cl_allowed()));
notify pgrst, 'reload schema';
