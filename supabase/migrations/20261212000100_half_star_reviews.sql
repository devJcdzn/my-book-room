begin;

drop function public.recent_community_book_reviews(text);
alter table public.community_book_reviews
  drop constraint community_book_reviews_rating_check,
  alter column rating type numeric using rating::numeric,
  add constraint community_book_reviews_rating_check
    check (rating between 0.5 and 5 and rating * 2 = trunc(rating * 2));

create function public.recent_community_book_reviews(p_book_key text)
returns table (rating numeric, review text, published_at timestamptz)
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

commit;
