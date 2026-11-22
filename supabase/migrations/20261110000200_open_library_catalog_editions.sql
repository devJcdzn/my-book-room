create table public.open_library_catalog_editions (
  isbn text primary key check (isbn ~ '^([0-9]{13}|[0-9]{9}[0-9X])$'),
  work_key text not null references public.open_library_books(work_key),
  edition_key text not null check (edition_key ~ '^/books/[A-Za-z0-9_-]{1,193}$')
);

alter table public.open_library_catalog_editions enable row level security;
grant select on public.open_library_catalog_editions to anon, authenticated;
create policy "Read catalog editions" on public.open_library_catalog_editions
  for select to anon, authenticated using (true);

create function public.remember_open_library_catalog_edition(p_isbn text, p_work_key text, p_edition_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.open_library_catalog_editions (isbn, work_key, edition_key)
  values (p_isbn, p_work_key, p_edition_key)
  on conflict (isbn) do nothing;
$$;

revoke all on function public.remember_open_library_catalog_edition(text, text, text) from public;
grant execute on function public.remember_open_library_catalog_edition(text, text, text) to authenticated;
