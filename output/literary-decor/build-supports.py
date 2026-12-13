"""Run in the connected Blender. Creates a separate scene; preserves prior scenes."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT = Path('/Users/lopesjean/Projects/my-book-room/output/literary-decor/free-supports')
OUT.mkdir(exist_ok=True)
H = math.sqrt(2 / 3)
scene = bpy.data.scenes.new('Apoios — móveis gratuitos')
bpy.context.window.scene = scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'Standard'
world = bpy.data.worlds.new('Estudo — world'); world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.78, .73, .63, 1)
world.node_tree.nodes['Background'].inputs[1].default_value = .7
scene.world = world

def mat(name, color):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = True
    rgb = [int(color[i:i+2], 16) / 255 for i in (0,2,4)]
    rgb = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    m.diffuse_color = (*rgb,1)
    p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*rgb,1)
    p.inputs['Roughness'].default_value = .85; p.inputs['Specular IOR Level'].default_value = .12
    return m
sage = mat('study_cover', '586349'); pages = mat('study_pages', 'E7D8B5')
brass = mat('study_brass', 'B69A62'); blue = mat('study_ink', '657E89')
wax = mat('study_wax', 'F0DFB5'); feather = mat('study_feather', 'D6CBAE')
dark = mat('study_outline', '48382C'); flame = mat('study_flame', 'E9AD4D')
parts = []; assets = []; roots = []

def finish_part(o, material, bevel=0):
    if bevel:
        mod = o.modifiers.new('Soft edges','BEVEL'); mod.width = bevel; mod.segments = 3
        bpy.ops.object.modifier_apply(modifier=mod.name)
    o.data.materials.append(material); parts.append(o)
    return o

def box(name, loc, dims, material, bevel=.006):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object; o.name = name; o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_part(o, material, bevel)

def cone(name, loc, r1, r2, depth, material, vertices=32):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc)
    o = bpy.context.object; o.name = name
    return finish_part(o,material,.003)

def tube(name, points, radius, material):
    curve = bpy.data.curves.new(name, 'CURVE'); curve.dimensions = '3D'; curve.resolution_u = 2
    curve.bevel_depth = radius; curve.bevel_resolution = 2
    spline = curve.splines.new('POLY'); spline.points.add(len(points)-1)
    for p, co in zip(spline.points, points): p.co = (*co,1)
    o = bpy.data.objects.new(name,curve); scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH'); o=bpy.context.object
    return finish_part(o,material)

def finish(model_id, label):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]; bpy.ops.object.join()
    body=bpy.context.object; body.name=model_id
    scene.cursor.location=(0,0,0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    body.data.update()
    verts=[]
    for v in body.data.vertices:
        co=v.co+v.normal*.002; co.z=max(.0005,co.z); verts.append(co)
    mesh=bpy.data.meshes.new(model_id+'-outline'); mesh.from_pydata(verts,[],[tuple(reversed(p.vertices[:])) for p in body.data.polygons]); mesh.materials.append(dark); mesh.update()
    outline=bpy.data.objects.new(model_id+'-outline',mesh); scene.collection.objects.link(outline)
    root=bpy.data.objects.new(model_id+'-root',None); scene.collection.objects.link(root)
    body.parent=root; outline.parent=root
    bpy.ops.object.select_all(action='DESELECT')
    for o in (root,body,outline): o.select_set(True)
    bpy.context.view_layer.objects.active=body
    path=OUT/(model_id+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
    for o in (body,outline): o.data.calc_loop_triangles()
    coords=[v.co for o in (body,outline) for v in o.data.vertices]
    dimensions=[max(v[i] for v in coords)-min(v[i] for v in coords) for i in range(3)]
    assets.append({'id':model_id,'label':label,'file':path.name,'dimensions_blender':dimensions,'footprint_tiles':dimensions[:2],'height_tiles':dimensions[2]/H,'pivot':[0,0,0],'triangles':sum(len(o.data.loop_triangles) for o in (body,outline)),'materials':[m.name for m in body.data.materials]+[dark.name],'bytes':path.stat().st_size,'creditCost':1,'genres':['fantasy'],'surfaces':['desk','shelf']})
    roots.append(root); parts.clear()
    return root


wood=mat('support_wood','B88B58')
box('Side table top',(0,0,.675*H),(.65,.55,.05*H),wood)
for x in (-.255,.255):
    for y in (-.205,.205):box('Side table leg',(x,y,.325*H),(.055,.055,.65*H),wood,.005)
finish('side-table-support','Mesa lateral')
box('Low shelf left',(-.575,0,.55*H),(.05,.45,1.1*H),wood)
box('Low shelf right',(.575,0,.55*H),(.05,.45,1.1*H),wood)
box('Low shelf back',(0,.205,.55*H),(1.1,.04,1.1*H),wood,.003)
for z in (.075,.55,1.075):box('Low shelf board',(0,0,z*H),(1.2,.45,.05*H),wood)
finish('low-shelf-support','Estante baixa')
for a in assets:a['creditCost']=0;a['genres']=[];a['surfaces']=['floor']
(OUT/'manifest.json').write_text(json.dumps({'assets':assets},indent=2,ensure_ascii=False))
# Place both models side by side and render a preview.
roots[0].location=(-.65,0,0);roots[1].location=(.55,0,0)
bpy.ops.object.camera_add(location=(3,-4,3));cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=2.9
cam.rotation_euler=(Vector((0,0,.4))-cam.location).to_track_quat('-Z','Y').to_euler();scene.camera=cam
bpy.ops.object.light_add(type='AREA',location=(-3,-4,6));bpy.context.object.data.energy=450;bpy.context.object.data.size=4
scene.render.filepath=str(OUT/'supports-preview.png');bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'free-supports.blend'))
result={'assets':assets}
