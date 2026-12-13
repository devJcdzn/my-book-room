"""Run with interactive Blender MCP. Rebuild exportable outlines from preserved source meshes."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector
BASE = Path('/Users/lopesjean/Projects/my-book-room/output/literary-decor')
models = json.loads((BASE/'cozy-manifest.json').read_text())['assets']
scene = bpy.data.scenes.new('Colecionáveis — cozy contornado')
bpy.context.window.scene = scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Colecionáveis cozy world')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.78,.73,.63,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .7
standard = BASE.parent/'room-3d-prototype/cozy-room-outlined.blend'
with bpy.data.libraries.load(str(standard), link=False) as (src,dst):
    dst.materials = ['cozy_outline']
outline_material = dst.materials[0]
roots = []
report = []
for model in models:
    mid = model['id']
    slug = {'Estudo encantado':'estudo-encantado','Maré mitológica':'mare-mitologica','Arquivo de mistérios':'arquivo-de-misterios','Terror de papel':'terror-de-papel'}.get(model['collection'],'free-supports')
    folder = BASE/slug
    source = BASE/'estudo-encantado/estudo-encantado.blend' if mid.startswith('study-') else BASE/'free-supports/free-supports.blend' if model['cost']==0 else BASE/'literary-expansion.blend'
    with bpy.data.libraries.load(str(source), link=False) as (src,dst):
        dst.objects = [mid]
    body = dst.objects[0]
    scene.collection.objects.link(body)
    body.parent = None
    body.location = (0,0,0)
    body.rotation_euler = (0,0,0)
    body.scale = (1,1,1)
    body.hide_render = False
    body.hide_viewport = False
    body.data.update()
    width = .014 if model['cost']==0 else .012 if mid=='mare-stone-pedestal' else .006 if mid in ('study-clasp-book','horror-web-book','archive-magnifier') else .008
    verts = []
    for v in body.data.vertices:
        co = v.co + v.normal*width
        if model['placement']!='wall': co.z = max(.0005,co.z)
        verts.append(co)
    mesh = bpy.data.meshes.new(mid+'-cozy-outline')
    mesh.from_pydata(verts,[],[tuple(reversed(p.vertices[:])) for p in body.data.polygons])
    mesh.materials.append(outline_material)
    mesh.update()
    hull = bpy.data.objects.new(mid+'-cozy-outline',mesh)
    scene.collection.objects.link(hull)
    root = bpy.data.objects.new(mid+'-cozy-root',None)
    scene.collection.objects.link(root)
    body.parent = root
    hull.parent = root
    root['model_id'] = mid
    root['outline_width'] = width
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (root,body,hull): obj.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.export_scene.gltf(filepath=str(folder/(mid+'.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
    points = [v.co for obj in (body,hull) for v in obj.data.vertices]
    # Blender Z-up -> glTF Y-up.
    gltf = [(p.x,p.z,-p.y) for p in points]
    bounds = {key:[fn(p[i] for p in gltf) for i in range(3)] for key,fn in [('min',min),('max',max)]}
    report.append({**model,'id':mid,'folder':slug,'outlineWidth':width,'bounds':bounds,'bytes':(folder/(mid+'.glb')).stat().st_size})
    roots.append(root)
    body.hide_render = hull.hide_render = True
bpy.ops.object.camera_add()
cam = bpy.context.object
cam.data.type = 'ORTHO'
scene.camera = cam
bpy.ops.object.light_add(type='AREA',location=(-3,-4,6))
light = bpy.context.object
light.data.energy = 450
light.data.size = 4
light.rotation_euler = (Vector((0,0,.3))-light.location).to_track_quat('-Z','Y').to_euler()
(BASE/'cozy-manifest.json').write_text(json.dumps({'revision':'cozy-outlines-v1','assets':report},indent=2,ensure_ascii=False)+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(BASE/'literary-cozy.blend'))
result = {'models':len(report),'file':bpy.data.filepath}
# Four real views per model; same camera, light and palette as the room catalog.
for root,asset in zip(roots,report):
    for obj in root.children: obj.hide_render = False
    bounds = asset['bounds']
    target = Vector((0,0,(bounds['min'][1]+bounds['max'][1])/2))
    span = max(bounds['max'][i]-bounds['min'][i] for i in range(3))
    cam.data.ortho_scale = span*1.85
    for index,angle in enumerate((45,135,225,315),1):
        a = math.radians(angle)
        cam.location = target + Vector((3*math.sin(a),-3*math.cos(a),math.sqrt(6)))
        cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
        name = asset['id']+'.png' if asset['folder']=='free-supports' and index==1 else asset['id']+'-view-'+str(index)+'.png'
        scene.render.filepath = str(BASE/asset['folder']/name)
        bpy.ops.render.render(write_still=True)
    for obj in root.children: obj.hide_render = True
# Leave a useful overview open in Blender, preserving model-local export origins.
for index,root in enumerate(roots):
    root.location = ((index%4)*1.1,(index//4)*1.0,0)
    for obj in root.children: obj.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=str(BASE/'literary-cozy.blend'))
result = {'models':len(report),'views':len(report)*4,'file':bpy.data.filepath}
