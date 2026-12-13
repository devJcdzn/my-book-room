"""Audit the approved meshes and repair shelf contacts and book silhouettes."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT = Path('/Users/lopesjean/Projects/my-book-room/output/room-3d-prototype')
H = math.sqrt(2/3)
manifest = json.loads((OUT/'manifest.json').read_text())
# Closed books are much thinner than furniture: a 0.02 shell swallowed their pages.
book = bpy.data.objects['livro']
hull = bpy.data.objects['livro_outline']
if not hull.get('thin_book_outline'):
    hull.data = hull.data.copy()
    for source, target in zip(book.data.vertices, hull.data.vertices):
        target.co = source.co + source.normal * .004
    hull.data.update()
    hull['thin_book_outline'] = True
# Complete shelf-front joins using the existing outline material and mesh.
hull = bpy.data.objects['estante_outline']
if not hull.get('shelf_contacts'):
    old = hull.data
    vertices = [v.co.copy() for v in old.vertices]
    faces = [tuple(p.vertices) for p in old.polygons]
    for z in (.04,.67,1.3,1.93,2.56):
        points = [Vector((x, -.305, (z+dz)*H)) for x,dz in [(-.725,-.04),(.725,-.04),(.725,.04),(-.725,.04)]]
        start = len(vertices)
        for i,p in enumerate(points):
            tangent = (points[(i+1)%4]-points[(i-1)%4]).normalized()
            radial = tangent.cross(Vector((0,1,0))).normalized()
            for j in range(6):
                a = j*math.tau/6
                vertices.append(p + .007*(radial*math.cos(a)+Vector((0,math.sin(a),0))))
        for i in range(4):
            for j in range(6):
                faces.append((start+i*6+j,start+((i+1)%4)*6+j,start+((i+1)%4)*6+(j+1)%6,start+i*6+(j+1)%6))
    mesh = bpy.data.meshes.new('estante_outline_contacts')
    mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(bpy.data.materials['cozy_outline'])
    mesh.update(); hull.data = mesh; hull['shelf_contacts'] = True
# Dedicated open book: no intersecting closed-book shells at the binding.
if 'livro-aberto_root' not in bpy.data.objects:
    parts = []
    for side in (-1,1):
        for role,width,depth,height,z in [('book_cover',.263,.305,.006,.006),('book_pages',.253,.295,.023,.02)]:
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side*.132,0,z))
            obj = bpy.context.object
            obj.dimensions=(width,depth,height)
            bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
            bevel=obj.modifiers.new('Soft edge','BEVEL');bevel.width=.002;bevel.segments=1
            bpy.ops.object.modifier_apply(modifier=bevel.name)
            obj.data.materials.append(bpy.data.materials[role])
            parts.append(obj)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts: obj.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join();body=bpy.context.object;body.name='livro-aberto'
    bpy.context.scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR');body.data.update()
    mesh=bpy.data.meshes.new('livro-aberto_outline')
    mesh.from_pydata([v.co+v.normal*.003 for v in body.data.vertices],[],[tuple(reversed(p.vertices[:])) for p in body.data.polygons]);mesh.update()
    outline=bpy.data.objects.new('livro-aberto_outline',mesh);bpy.context.scene.collection.objects.link(outline)
    mesh.materials.append(bpy.data.materials['cozy_outline']);outline['visual_only']=True
    root=bpy.data.objects.new('livro-aberto_root',None);bpy.context.scene.collection.objects.link(root)
    body.parent=root;outline.parent=root
    root.hide_render=True
    manifest['assets'].append({'name':'livro-aberto','file':'glb/livro-aberto.glb','footprint':[.53,.31],'height_tiles':.035,'materials':['book_cover','book_pages','cozy_outline'],'physics':'static'})
report=[]
for asset in manifest['assets']:
    name=asset['name'];root=bpy.data.objects[name+'_root']
    meshes=[o for o in root.children if o.type=='MESH']
    invalid=sum(1 for o in meshes for v in o.data.vertices if not all(math.isfinite(c) for c in v.co))
    assert not invalid, name+' has invalid coordinates'
    for o in meshes: o.data.calc_loop_triangles()
    report.append({'asset':name,'triangles':sum(len(o.data.loop_triangles) for o in meshes),'invalid_vertices':invalid})
    if name not in ('livro','livro-aberto','estante'):continue
    location,rotation=root.location.copy(),root.rotation_euler.copy()
    root.location=(0,0,0);root.rotation_euler=(0,0,0)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root]+meshes:o.select_set(True)
    bpy.context.view_layer.objects.active=meshes[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/asset['file']),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
    root.location,root.rotation_euler=location,rotation
    asset['triangles']=report[-1]['triangles'];asset['bytes']=(OUT/asset['file']).stat().st_size
manifest['totals']={'triangles':sum(a['triangles'] for a in manifest['assets']),'bytes':sum(a['bytes'] for a in manifest['assets'])}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
(OUT/'asset-contact-audit.json').write_text(json.dumps(report,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cozy-room-outlined.blend'))
result={'assets_audited':len(report),'totals':manifest['totals'],'repaired':['livro','livro-aberto','estante']}
