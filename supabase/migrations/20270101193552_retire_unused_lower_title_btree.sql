-- Catalogue searches use ILIKE '%term%'; lower(title) btree does not support that query.
-- Rollback: create index films_title_idx on public.films (lower(title));
do $$
begin
  if exists(select 1 from pg_stat_user_indexes where indexrelid=to_regclass('public.films_title_idx')
    and idx_scan=0 and pg_get_indexdef(indexrelid)='CREATE INDEX films_title_idx ON public.films USING btree (lower(title))') then
    drop index public.films_title_idx;
  end if;
end $$;
