import urllib.request,urllib.parse,json,time,struct
from pathlib import Path
queries=[('Dom Casmurro','Machado de Assis'),('O Pequeno Príncipe','Saint-Exupéry'),('A Hora da Estrela','Clarice Lispector'),('Capitães da Areia','Jorge Amado'),('Vidas Secas','Graciliano Ramos'),('Memórias Póstumas de Brás Cubas','Machado de Assis'),('O Hobbit','Tolkien'),('Orgulho e Preconceito','Jane Austen'),('A Metamorfose','Kafka'),('O Cortiço','Aluísio Azevedo')]
def get(url):
 for attempt in range(3):
  try:
   with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'NooklyWebPrototype/0.1 (catalog verification)'}),timeout=35) as r:return r.status,r.headers,r.read()
  except Exception:
   if attempt==2:raise
   time.sleep(2)
rows=json.loads(Path('src/lib/demo-catalog.json').read_text()) if Path('src/lib/demo-catalog.json').exists() else []
queries=queries[len(rows):]
for title,author in queries:
 params=urllib.parse.urlencode({'title':title,'lang':'pt','limit':12,'fields':'key,title,author_name,cover_i,first_publish_year,edition_key,editions,editions.key,editions.isbn,editions.cover_i,editions.language,editions.number_of_pages'})
 docs=json.loads(get('https://openlibrary.org/search.json?'+params)[2])['docs'];found=None
 for d in docs:
  for e in d.get('editions',{}).get('docs',[]):
   key=e.get('key');edition=json.loads(get('https://openlibrary.org'+key+'.json')[2]);covers=edition.get('covers',[]) or ([d['cover_i']] if d.get('cover_i') else [])
   for cover in covers:
    if cover<1:continue
    url=f'https://covers.openlibrary.org/b/id/{cover}-L.jpg?default=false'
    try:
     status,h,image=get(url)
     if status==200 and h.get('Content-Type','').startswith('image/') and len(image)>2000:
      found={'workKey':d['key'],'editionKey':key,'isbn':(edition.get('isbn_13') or edition.get('isbn_10') or [None])[0],'coverId':cover,'coverUrl':url,'firstPublishYear':d.get('first_publish_year'),'verifiedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'imageBytes':len(image)};break
    except Exception:pass
   if found:break
  if found:break
 if not found:raise Exception('No verified cover: '+title)
 rows.append(found);print(title,found['coverId'],found['imageBytes'],flush=True)
 Path('src/lib/demo-catalog.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
 time.sleep(1)
