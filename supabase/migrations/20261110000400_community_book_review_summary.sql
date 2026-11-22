create function public.community_book_review_summary(p_book_key text)
returns table (average_rating numeric, review_count bigint)
language sql stable security definer set search_path = ''
as $$
  select round(avg(r.rating), 1), count(*)
  from public.community_book_reviews r
  where r.book_key = p_book_key
$$;

revoke all on function public.community_book_review_summary(text) from public;
grant execute on function public.community_book_review_summary(text) to anon, authenticated;
