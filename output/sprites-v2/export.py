"""Crop and uniformly downsample generated RGBA sprites; no background masking."""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent
SPECS = {
    'mesa': (1.8, 1, 1.2), 'cadeira': (.75, .8, 1.55),
    'luminaria': (.65, .65, 2.5), 'planta': (.5, .5, .75),
    'tapete': (3, 2.4, .02), 'estante': (1.6, .6, 2.6),
    'quadro': (.65, .06, .85), 'livro': (.35, .25, .06),
    'almofada': (1, .8, .12), 'gato': (.75, .6, .3),
    'piso': (6, 6, .08), 'parede-esquerda': (6, .08, 3.2),
    'parede-direita': (6, .08, 3.2),
}
VIEWS = ['frente-direita', 'frente-esquerda', 'costas-esquerda', 'costas-direita']
entries = []
for name, dims in SPECS.items():
    source = Image.open(ROOT / 'source' / f'{name}.png')
    assert source.mode == 'RGBA', (name, source.mode)
    alpha = source.getchannel('A')
    assert alpha.getextrema()[0] == 0 and alpha.getextrema()[1] >= 250, (name, alpha.getextrema())
    assert all(source.getpixel(p)[3] == 0 for p in [(0, 0), (source.width-1, 0), (0, source.height-1), (source.width-1, source.height-1)]), name
    cols, rows = (4, 4) if name == 'gato' else (4, 2) if name == 'livro' else (1, 1) if name in ['piso', 'parede-esquerda', 'parede-direita'] else (2, 2)
    for row in range(rows):
        for col in range(cols):
            cell = source.crop((col*source.width//cols, row*source.height//rows, (col+1)*source.width//cols, (row+1)*source.height//rows))
            # Ignore almost transparent generation noise when measuring the silhouette.
            # Preserve the original alpha; this changes the crop only, not the pixels.
            box = cell.getchannel('A').point(lambda a: 255 if a >= 128 else 0).getbbox()
            assert box, (name, row, col)
            box = (max(0, box[0]-2), max(0, box[1]-2), min(cell.width, box[2]+2), min(cell.height, box[3]+2))
            sprite = cell.crop(box)
            l, p, z = dims
            if name == 'livro' and row == 1:
                l, p, z = .25, .06, .35
            # Uniform scale, never independently fit width and height.
            width = round((l+p)*32)
            if name == 'quadro':
                width = round(l*32 + p*32)
            if name.startswith('parede'):
                width = 192
            height = round(sprite.height * width / sprite.width)
            assert sprite.width >= 2*width and sprite.height >= 2*height, name
            reduced = sprite.resize((width, height), Image.Resampling.LANCZOS)
            output = Image.new('RGBA', (width+16, height+16))
            output.paste(reduced, (8, 8))
            view = VIEWS[row] if name == 'gato' else VIEWS[col] if name == 'livro' else VIEWS[row*2+col] if cols == 2 else 'cena'
            pose = '-em-pe' if name == 'livro' and row == 1 else '-deitado' if name == 'livro' else ''
            frame = f'-sleep-{col}' if name == 'gato' else ''
            filename = f'{name}{pose}-{view}{frame}.png'
            output.save(ROOT / 'png' / filename)
            pivot = [8+width/2, 8+height-(l+p)*8]
            if name == 'piso':
                pivot = [8+width/2, 8]  # rear corner, world origin
            elif name == 'parede-esquerda':
                pivot = [8+width, 8+height-96]
            elif name == 'parede-direita':
                pivot = [8, 8+height-96]
            elif name == 'quadro':
                pivot = [8+width/2, 8+height/2]
            entries.append({'item': name, 'file': 'png/'+filename, 'view': view, 'frame': col if name == 'gato' else None, 'duration_ms': 400 if name == 'gato' else None, 'width': output.width, 'height': output.height, 'footprint': [l,p], 'height_tiles': z, 'pivot': pivot, 'pivot_status': 'geometric estimate; needs integration check', 'alpha_extrema': output.getchannel('A').getextrema(), 'uniform_scale': width/sprite.width, 'source_crop': list(box)})

(ROOT/'manifest.json').write_text(json.dumps({'tile': [64,32], 'vertical_unit':32, 'margin':8, 'status':'exported; geometry and device validation pending', 'entries':entries}, indent=2))
print(f'Exported {len(entries)} RGBA PNGs; all sources passed alpha checks.')
