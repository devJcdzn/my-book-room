alter table nookly.posts drop constraint posts_kind_check,
  add constraint posts_kind_check check (kind in ('start','session','completion','room','welcome','book')),
  add constraint shared_book_content check (kind <> 'book' or (
    jsonb_typeof(body#>'{book,title}') is not distinct from 'string'
    and jsonb_typeof(body#>'{book,author}') is not distinct from 'string'
  ));

-- Resolve only the front cover from the owner's currently published library.
-- A post must not retain a scan when the book is hidden or its artwork changes.
create or replace view nookly.timeline as
select a.*,to_jsonb(p) as person,
  (select count(*) from nookly.likes l where l.post=a.id and nookly.allowed(l.actor)) as likes,
  exists(select from nookly.likes l where l.post=a.id and l.actor=auth.uid()) as liked,
  (select b.book#>>'{scan,cover}' from nookly.books b
    join nookly.profiles r on r.id=b.owner
    where b.owner=a.owner and b.id=a.body#>>'{book,id}' and r.library_visible
      and a.kind in ('start','session','completion','book')) as "coverVersion"
from nookly.posts a join nookly.people p on p.id=a.owner
where p.visible and not a.removed and not exists(
  select from nookly.reports r where r.actor=auth.uid() and r.post=a.id
);
