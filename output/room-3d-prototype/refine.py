import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/.codex/worktrees/nookly-skia-room/my-book-room/output/room-3d-prototype')
scene=bpy.context.scene
assert Path(bpy.data.filepath).name == 'cozy-room.blend', 'Open approved prototype first'
H=math.sqrt(2/3)
body=bpy.data.objects['planta']
old=body.data
verts=[v.co.copy() for v in old.vertices]
faces=[];indices=[]
leaf_index=next(i for i,m in enumerate(old.materials) if m.name=='cozy_leaf')
for p in old.polygons:
    if p.material_index!=leaf_index:
        faces.append(tuple(p.vertices));indices.append(p.material_index)
# Six curved, pointed blades. Closed top/bottom surfaces; no spherical leaf blobs.
for leaf in range(6):
    angle=leaf*math.tau/6+.18
    radial=Vector((math.cos(angle),math.sin(angle),0))
    side=Vector((-math.sin(angle),math.cos(angle),0))
    start=len(verts);steps=12
    for layer in (0,1):
        for j in range(steps+1):
            t=j/steps
            width=math.sin(math.pi*t)*.075
            reach=.025+.2*t
            height=(.34+.39*t+.025*math.sin(math.pi*t))*H
            for k in (-1,0,1):
                p=radial*reach+side*(k*width)
                p.z=height+(1-abs(k))*.018*math.sin(math.pi*t)*H-layer*.006
                verts.append(p)
    count=(steps+1)*3
    for j in range(steps):
        for k in range(2):
            a=start+j*3+k;b=a+1;c=a+4;d=a+3
            faces.extend([(a,b,c,d),(d+count,c+count,b+count,a+count)])
            indices.extend([leaf_index,leaf_index])
        for k in (0,2):
            a=start+j*3+k;b=a+3
            faces.append((a,a+count,b+count,b) if k==0 else (b,b+count,a+count,a))
            indices.append(leaf_index)
    for j in (0,steps):
        a=start+j*3
        faces.append((a,a+1,a+2,a+2+count,a+1+count,a+count))
        indices.append(leaf_index)
# Remove unused vertices from the replaced spherical foliage.
used=sorted({v for face in faces for v in face});remap={v:i for i,v in enumerate(used)}
mesh=bpy.data.meshes.new('planta_curved_blades')
mesh.from_pydata([verts[i] for i in used],[],[tuple(remap[i] for i in f) for f in faces])
for material in old.materials:mesh.materials.append(material)
for p,index in zip(mesh.polygons,indices):
    p.material_index=index;p.use_smooth=(index==leaf_index)
mesh.update();body.data=mesh
hull=bpy.data.objects['planta_outline']
outline=bpy.data.meshes.new('planta_curved_outline')
outline.from_pydata([v.co+v.normal*.02 for v in mesh.vertices],[],[tuple(reversed(p.vertices[:])) for p in mesh.polygons])
outline.materials.append(bpy.data.materials['cozy_outline']);outline.update();hull.data=outline
# Chair front is opposite its backrest (+Y). Rotate it to face the table.
chair=bpy.data.objects['cadeira_root'];chair.location=(-.15,-1.15,0);chair.rotation_euler.z=math.pi
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.shading.type='MATERIAL'
bpy.context.view_layer.update()
manifest=json.loads((OUT/'manifest.json').read_text())
for asset in manifest['assets']:
    name=asset['name'];root=bpy.data.objects[name+'_root'];visuals=list(root.children)
    original_location=root.location.copy();original_rotation=root.rotation_euler.copy()
    root.location=(0,0,0);root.rotation_euler=(0,0,0)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [root]+visuals:obj.select_set(True)
    bpy.context.view_layer.objects.active=bpy.data.objects[name]
    bpy.ops.export_scene.gltf(filepath=str(OUT/asset['file']),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
    root.location=original_location;root.rotation_euler=original_rotation
    asset['triangles']=0
    for obj in visuals:
        obj.data.calc_loop_triangles();asset['triangles']+=len(obj.data.loop_triangles)
    asset['bytes']=(OUT/asset['file']).stat().st_size
    asset['scene_position']=list(root.location)
    asset['scene_rotation']=list(root.rotation_euler)
manifest['revision']='MCP visual adjustments: six curved leaves; chair faces table'
manifest['totals']={'triangles':sum(a['triangles'] for a in manifest['assets']),'bytes':sum(a['bytes'] for a in manifest['assets'])}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cozy-room-refined.blend'))
result={'file':bpy.data.filepath,'totals':manifest['totals'],'chair_rotation_degrees':180,'leaf_count':6}

