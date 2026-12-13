"""Add real support/seat seams to the approved chair, without extra materials."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT = Path('/Users/lopesjean/Projects/my-book-room/output/room-3d-prototype')
hull = bpy.data.objects['cadeira_outline']
if not hull.get('seat_seams'):
    old = hull.data
    vertices = [v.co.copy() for v in old.vertices]
    faces = [tuple(p.vertices) for p in old.polygons]
    for x in (-.28, .28):
        points = [Vector((x+dx, .26+dy, .704*math.sqrt(2/3))) for dx,dy in [(-.046,-.046),(.046,-.046),(.046,.046),(-.046,.046)]]
        start = len(vertices)
        for i,p in enumerate(points):
            tangent = (points[(i+1)%4]-points[(i-1)%4]).normalized()
            outward = Vector((tangent.y,-tangent.x,0))
            for j in range(6):
                a = j*math.tau/6
                vertices.append(p+.006*(outward*math.cos(a)+Vector((0,0,math.sin(a)))))
        for i in range(4):
            for j in range(6):
                faces.append((start+i*6+j,start+((i+1)%4)*6+j,start+((i+1)%4)*6+(j+1)%6,start+i*6+(j+1)%6))
    mesh = bpy.data.meshes.new('cadeira_outline_seams')
    mesh.from_pydata(vertices,[],faces)
    mesh.materials.append(bpy.data.materials['cozy_outline'])
    mesh.update()
    hull.data = mesh
    hull['seat_seams'] = True
root = bpy.data.objects['cadeira_root']
location, rotation = root.location.copy(), root.rotation_euler.copy()
root.location = (0,0,0)
root.rotation_euler = (0,0,0)
bpy.ops.object.select_all(action='DESELECT')
for obj in [root]+list(root.children): obj.select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects['cadeira']
bpy.ops.export_scene.gltf(filepath=str(OUT/'glb/cadeira.glb'),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
root.location, root.rotation_euler = location, rotation
manifest = json.loads((OUT/'manifest.json').read_text())
asset = next(a for a in manifest['assets'] if a['name']=='cadeira')
asset['triangles'] = 0
for obj in root.children:
    obj.data.calc_loop_triangles()
    asset['triangles'] += len(obj.data.loop_triangles)
asset['bytes'] = (OUT/'glb/cadeira.glb').stat().st_size
manifest['totals'] = {'triangles':sum(a['triangles'] for a in manifest['assets']),'bytes':sum(a['bytes'] for a in manifest['assets'])}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cozy-room-outlined.blend'))
result = {'chair':asset,'totals':manifest['totals']}
