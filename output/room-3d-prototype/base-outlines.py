"""Run through Blender MCP with cozy-room-refined.blend open."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/.codex/worktrees/nookly-skia-room/my-book-room/output/room-3d-prototype')
assert Path(bpy.data.filepath).name=='cozy-room-refined.blend'
H=math.sqrt(2/3)

def rectangle(w,d,z,x=0,y=0,r=.008):
    r=min(r,w/4,d/4)
    points=[]
    for cx,cy,start in [(w/2-r,d/2-r,0),(-w/2+r,d/2-r,90),(-w/2+r,-d/2+r,180),(w/2-r,-d/2+r,270)]:
        for j in range(5):
            a=math.radians(start+j*90/4)
            points.append(Vector((x+cx+r*math.cos(a),y+cy+r*math.sin(a),z)))
    return points

paths={name:[] for name in ['mesa','cadeira','luminaria','planta','tapete','estante','quadro','livro','almofada','piso','parede-esquerda','parede-direita']}
for x in (-.75,.75):
    for y in (-.35,.35):paths['mesa'].append(rectangle(.12,.12,.033,x,y))
for x in (-.28,.28):
    for y in (-.26,.26):paths['cadeira'].append(rectangle(.09,.09,.033,x,y))
for name,w,d,z,r in [('luminaria',.6,.6,.009,.008),('tapete',3,2.4,.009,.007),('estante',1.6,.6,.009,.008),('quadro',.65,.06,.009,.008),('livro',.35,.25,.006,.008),('almofada',1,.8,.025,.045),('piso',6,6,-.08*H+.009,.008),('parede-esquerda',6,.1,.009,.008),('parede-direita',6,.1,.009,.008)]:
    paths[name].append(rectangle(w,d,z,r=r))
paths['planta'].append([Vector((.18*math.cos(i*math.tau/32),.18*math.sin(i*math.tau/32),.009)) for i in range(32)])
for name,rings in paths.items():
    hull=bpy.data.objects[name+'_outline'];old=hull.data
    vertices=[v.co.copy() for v in old.vertices]
    faces=[tuple(p.vertices) for p in old.polygons]
    for points in rings:
        start=len(vertices);n=len(points);sides=6;radius=.009 if name!='livro' else .006
        for i,p in enumerate(points):
            tangent=(points[(i+1)%n]-points[(i-1)%n]).normalized()
            outward=Vector((tangent.y,-tangent.x,0))
            for j in range(sides):
                a=j*math.tau/sides
                vertices.append(p+radius*(outward*math.cos(a)+Vector((0,0,math.sin(a)))))
        for i in range(n):
            for j in range(sides):
                faces.append((start+i*sides+j,start+((i+1)%n)*sides+j,start+((i+1)%n)*sides+(j+1)%sides,start+i*sides+(j+1)%sides))
    mesh=bpy.data.meshes.new(name+'_outline_with_base')
    mesh.from_pydata(vertices,[],faces);mesh.materials.append(bpy.data.materials['cozy_outline']);mesh.update()
    for p in list(mesh.polygons)[len(old.polygons):]:p.use_smooth=True
    hull.data=mesh;hull['base_outline']=True
manifest=json.loads((OUT/'manifest.json').read_text())
for asset in manifest['assets']:
    name=asset['name'];root=bpy.data.objects[name+'_root'];visuals=list(root.children)
    location=root.location.copy();rotation=root.rotation_euler.copy()
    root.location=(0,0,0);root.rotation_euler=(0,0,0)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [root]+visuals:obj.select_set(True)
    bpy.context.view_layer.objects.active=bpy.data.objects[name]
    bpy.ops.export_scene.gltf(filepath=str(OUT/asset['file']),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
    root.location=location;root.rotation_euler=rotation
    asset['triangles']=0
    for obj in visuals:
        obj.data.calc_loop_triangles();asset['triangles']+=len(obj.data.loop_triangles)
    asset['bytes']=(OUT/asset['file']).stat().st_size
manifest['revision']='base-outlines-v1'
manifest['totals']={'triangles':sum(a['triangles'] for a in manifest['assets']),'bytes':sum(a['bytes'] for a in manifest['assets'])}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cozy-room-outlined.blend'))
scene=bpy.context.scene
scene.render.filepath=str(OUT/'base-outlines-render.png')
scene.render.resolution_percentage=100
bpy.ops.render.render(write_still=True)
result={'file':bpy.data.filepath,'totals':manifest['totals'],'outlined_assets':len(paths),'render':scene.render.filepath}
