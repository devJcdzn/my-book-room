"""Downsample once, create app-friendly copies and a visual review sheet."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
OUT=Path(__file__).parent
manifest=json.loads((OUT/'manifest.json').read_text())
for item in manifest:
 path=OUT/item['file'];image=Image.open(path).convert('RGBA')
 if image.size!=(item['width'],item['height']):image=image.resize((item['width'],item['height']),Image.Resampling.LANCZOS)
 webp=path.with_suffix('.webp')
 if not webp.exists() or webp.stat().st_mtime < path.stat().st_mtime:
  image.save(path,optimize=True)
  image.save(webp,quality=90,method=6)
 item['webp']=webp.name;item['pngBytes']=path.stat().st_size;item['webpBytes']=webp.stat().st_size
 alpha=image.getchannel('A').getbbox();assert alpha and alpha[0]>0 and alpha[1]>0 and alpha[2]<image.width and alpha[3]<image.height, (item['file'],alpha)
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',30)
sheet=Image.new('RGB',(1800,1320),'#F0E8DA');draw=ImageDraw.Draw(sheet)
for i,item in enumerate(x for x in manifest if x['variant']=='complete'):
 x=(i%3)*600;y=(i//3)*660
 image=Image.open(OUT/item['file']);image.thumbnail((580,580),Image.Resampling.LANCZOS)
 sheet.paste(image,(x+(600-image.width)//2,y+20),image)
 draw.text((x+300,y+620),item['name'],font=font,fill='#382B20',anchor='mm')
sheet.save(OUT/'collections-overview.jpg',quality=92)
print(json.dumps({'images':len(manifest),'webpBytes':sum(x['webpBytes'] for x in manifest)},indent=2))
