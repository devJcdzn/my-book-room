"""Align chair foot outlines and close the lamp stem/base joint."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT = Path('/Users/lopesjean/Projects/my-book-room/output/room-3d-prototype')
table = bpy.data.objects['mesa_outline']
if not table.get('feet_aligned'):
    table.data = table.data.copy()
    for vertex in list(table.data.vertices)[480:960]:
        vertex.co.z -= .024
    table.data.update()
    table['feet_aligned'] = True
chair = bpy.data.objects['cadeira_outline']
if not chair.get('feet_aligned'):
    chair.data = chair.data.copy()
    # Four base rings appended after the original 768-vertex silhouette shell.
    for vertex in list(chair.data.vertices)[768:1248]:
        vertex.co.z -= .024
    chair.data.update()
    chair['feet_aligned'] = True
lamp = bpy.data.objects['luminaria_outline']
if not lamp.get('stem_joint'):
    old = lamp.data
    vertices = [v.co.copy() for v in old.vertices]
    faces = [tuple(p.vertices) for p in old.polygons]
    start = len(vertices)
    for i in range(24):
        angle = i * math.tau / 24
        radial = Vector((math.cos(angle), math.sin(angle), 0))
        center = radial * .036 + Vector((0, 0, .08 * math.sqrt(2/3) + .004))
        for j in range(6):
            a = j * math.tau / 6
            vertices.append(center + .007 * (radial * math.cos(a) + Vector((0, 0, math.sin(a)))))
    for i in range(24):
        for j in range(6):
            faces.append((start+i*6+j, start+((i+1)%24)*6+j, start+((i+1)%24)*6+(j+1)%6, start+i*6+(j+1)%6))
    mesh = bpy.data.meshes.new('luminaria_outline_joint')
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(bpy.data.materials['cozy_outline'])
    mesh.update()
    lamp.data = mesh
    lamp['stem_joint'] = True
manifest = json.loads((OUT/'manifest.json').read_text())
for name in ('mesa', 'cadeira', 'luminaria'):
    root = bpy.data.objects[name+'_root']
    location, rotation = root.location.copy(), root.rotation_euler.copy()
    root.location = (0,0,0)
    root.rotation_euler = (0,0,0)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [root]+list(root.children): obj.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects[name]
    bpy.ops.export_scene.gltf(filepath=str(OUT/'glb'/f'{name}.glb'), export_format='GLB', use_selection=True, export_extras=True, export_animations=False, export_cameras=False, export_lights=False)
    root.location, root.rotation_euler = location, rotation
    asset = next(a for a in manifest['assets'] if a['name']==name)
    asset['triangles'] = 0
    for obj in root.children:
        obj.data.calc_loop_triangles()
        asset['triangles'] += len(obj.data.loop_triangles)
    asset['bytes'] = (OUT/'glb'/f'{name}.glb').stat().st_size
manifest['totals'] = {'triangles':sum(a['triangles'] for a in manifest['assets']), 'bytes':sum(a['bytes'] for a in manifest['assets'])}
(OUT/'manifest.json').write_text(json.dumps(manifest, indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cozy-room-outlined.blend'))
result = manifest['totals']
