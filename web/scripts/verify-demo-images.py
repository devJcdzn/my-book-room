import json,urllib.request,subprocess,concurrent.futures
from pathlib import Path
rows=json.loads(Path('src/lib/demo-catalog.json').read_text())
def verify(pair):
 i,row=pair
 p=Path(f'.data/verification/demo-{i+1}.jpg')
 for attempt in range(3):
  try:
   with urllib.request.urlopen(row['coverUrl'],timeout=30) as r:
    assert r.status==200 and r.headers['Content-Type'].startswith('image/')
    p.write_bytes(r.read())
   output=subprocess.check_output(['sips','-g','pixelWidth','-g','pixelHeight',str(p)],text=True)
   dims=[int(line.split(':')[1]) for line in output.splitlines() if 'pixelWidth:' in line or 'pixelHeight:' in line]
   assert min(dims)>1
   row.update(imageWidth=dims[0],imageHeight=dims[1]);print(i+1,dims,flush=True);return row
  except Exception:
   if attempt==2:raise
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool: rows=list(pool.map(verify,enumerate(rows)))
Path('src/lib/demo-catalog.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
