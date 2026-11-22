create table public.community_book_reviews (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_key text not null check (book_key ~ '^(/works/OL[0-9]+W|isbn:[0-9X]{10,13})$'),
  rating smallint not null check (rating between 1 and 5),
  review text check (char_length(review) <= 2000),
  published_at timestamptz not null default now(),
  primary key (user_id, book_key)
);
create index community_book_reviews_recent on public.community_book_reviews (book_key, published_at desc);

alter table public.community_book_reviews enable row level security;
revoke all on public.community_book_reviews from anon, authenticated;
grant select, insert, update, delete on public.community_book_reviews to authenticated;
create policy own_book_reviews on public.community_book_reviews
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create function public.recent_community_book_reviews(p_book_key text)
returns table (rating smallint, review text, published_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.rating, r.review, r.published_at
  from public.community_book_reviews r
  where r.book_key = p_book_key
  order by r.published_at desc, r.user_id
  limit 3
$$;
revoke all on function public.recent_community_book_reviews(text) from public;
grant execute on function public.recent_community_book_reviews(text) to anon, authenticated;
