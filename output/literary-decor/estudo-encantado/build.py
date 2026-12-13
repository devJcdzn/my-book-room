"""Run in the connected Blender. Creates a separate scene; preserves prior scenes."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT = Path('/Users/lopesjean/Projects/my-book-room/output/literary-decor/estudo-encantado')
H = math.sqrt(2 / 3)
scene = bpy.data.scenes.new('Estudo encantado — piloto')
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

# Closed book: 0.34 × 0.44 tiles, a little larger than the ordinary room book.
box('Bottom cover',(0,0,.013),(.34,.44,.026),sage)
box('Page block',(.008,0,.049),(.307,.408,.048),pages,.004)
box('Top cover',(0,0,.086),(.34,.44,.026),sage)
box('Spine',(-.158,0,.049),(.024,.44,.076),sage)
for y in (-.155,.155): box('Spine band',(-.16,y,.051),(.031,.021,.085),brass,.003)
box('Clasp strap',(.148,0,.091),(.094,.062,.019),brass,.004)
box('Clasp side',(.176,0,.059),(.016,.062,.068),brass,.003)
box('Clasp inset',(.13,0,.103),(.029,.025,.007),sage,.002)
book=finish('study-clasp-book','Livro com fecho')

# Broad, opaque blue glass silhouette; no runtime transparency.
cone('Bottle foot',(0,0,.017),.088,.09,.034,blue)
cone('Bottle body',(0,0,.079),.09,.078,.09,blue)
cone('Bottle shoulder',(0,0,.137),.078,.039,.028,blue)
cone('Bottle neck',(0,0,.165),.039,.039,.029,brass)
cone('Ink opening',(0,0,.183),.03,.03,.009,dark)
# Quill stem and a curved, solid feather vane.
start=Vector((0,0,.177)); end=Vector((.15,.045,.48))
tube('Quill shaft',[start,start.lerp(end,.5),end],.0045,brass)
axis=end-start; side=Vector((.85,0,-.42)).normalized()
verts=[]
for t,width in [(0.20,.009),(.35,.037),(.55,.052),(.75,.037),(.92,.018),(1,0)]:
    center=start+axis*t+Vector((0,.014*math.sin(t*math.pi),0))
    for offset in (-width,width): verts.append(center+side*offset)
faces=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(5)]
mesh=bpy.data.meshes.new('Quill vane');mesh.from_pydata(verts,[],faces);mesh.update()
o=bpy.data.objects.new('Quill vane',mesh);scene.collection.objects.link(o)
bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
mod=o.modifiers.new('Vane thickness','SOLIDIFY');mod.thickness=.006;bpy.ops.object.modifier_apply(modifier=mod.name)
finish_part(o,feather,.002)
ink=finish('study-ink-quill','Tinteiro com pena')

cone('Holder foot',(0,0,.014),.112,.112,.028,brass)
cone('Holder dish',(0,0,.037),.112,.123,.018,brass)
cone('Dish inset',(0,0,.048),.099,.099,.008,dark)
cone('Wax body',(0,0,.158),.061,.058,.218,wax)
cone('Melted top',(0,0,.267),.058,.058,.009,wax)
for x,y,z,length in [(.048,-.022,.24,.048),(-.037,-.034,.252,.024)]:
    cone('Wax drip',(x,y,z),.012,.014,length,wax,16)
tube('Wick',[(0,0,.268),(0,0,.29)],.003,dark)
bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=(.003,0,.32));o=bpy.context.object;o.scale=(.021,.015,.042)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);finish_part(o,flame)
# Taper the flame into a leaning tip.
for v in o.data.vertices:
    t=(v.co.z/.042+1)/2;v.co.x+=.012*t*t;v.co.x*=1-.55*t;v.co.y*=1-.4*t
candle=finish('study-reading-candle','Vela de estudo')

# Reuse the approved room desk for contact/scale previews.
before=set(scene.objects)
bpy.ops.import_scene.gltf(filepath='/Users/lopesjean/Projects/my-book-room/output/room-3d-prototype/glb-approved/mesa.glb')
desk=list(set(scene.objects)-before)
bpy.context.view_layer.update()
points=[o.matrix_world@Vector(c) for o in desk if o.type=='MESH' for c in o.bound_box]
# glTF importer converts back into Blender Z-up.
desk_top=max(p.z for p in points)
for root,pos in zip(roots,[(-.48,-.2,desk_top),(.04,.05,desk_top),(.50,.12,desk_top)]): root.location=pos
bpy.ops.object.camera_add(location=(3,-4,3));camera=bpy.context.object;camera.name='Pilot camera';camera.data.type='ORTHO';scene.camera=camera

def aim(target,scale,azimuth=45):
    a=math.radians(azimuth); target=Vector(target)
    camera.location=target+Vector((math.cos(a)*4,-math.sin(a)*4,4*math.tan(math.radians(30))))
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale
bpy.ops.object.light_add(type='AREA', location=(-3,-4,6));light=bpy.context.object;light.name='Pilot softbox';light.data.energy=450;light.data.shape='DISK';light.data.size=4
light.rotation_euler=(Vector((0,0,.8))-light.location).to_track_quat('-Z','Y').to_euler()

def render(name,target,scale,azimuth=45):
    aim(target,scale,azimuth);scene.render.filepath=str(OUT/name);bpy.ops.render.render(write_still=True)
render('desk-preview.png',(0,0,.78),2.35)
for root,asset in zip(roots,assets):
    for other in roots:
        for child in other.children: child.hide_render=other!=root
    for o in desk:o.hide_render=True
    root.location=(0,0,0)
    for index,angle in enumerate((45,135,225,315)):
        render(asset['id']+'-view-'+str(index+1)+'.png',(0,0,asset['dimensions_blender'][2]/2),max(asset['dimensions_blender'])*1.65,angle)
    root.location=(0,0,desk_top)
for root,pos in zip(roots,[(-.48,-.2,desk_top),(.04,.05,desk_top),(.50,.12,desk_top)]):root.hide_render=False;root.location=pos
for root in roots:
    for child in root.children: child.hide_render=False
for o in desk:o.hide_render=False
# Also inspect close-up of all three together.
render('collection-preview.png',(0,0,desk_top+.15),1.85)
manifest={'collection':'Estudo encantado','status':'pilot; app integration and mobile performance unverified','reference':'output/room-3d-prototype/glb-approved/','camera':{'projection':'orthographic','elevation':30,'azimuth':45},'vertical_unit':H,'outline_width':.002,'price_policy':'1 compatible Fantasy or Universal credit per object; metadata only','assets':assets}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
# Read exported GLBs back into a separate scene and measure their actual geometry.
validation=bpy.data.scenes.new('Estudo — GLB validation');bpy.context.window.scene=validation
checks=[]
for asset in assets:
    before=set(validation.objects);bpy.ops.import_scene.gltf(filepath=str(OUT/asset['file']))
    imported=list(set(validation.objects)-before);bpy.context.view_layer.update()
    points=[o.matrix_world@Vector(c) for o in imported if o.type=='MESH' for c in o.bound_box]
    checks.append({'id':asset['id'],'meshes':sum(o.type=='MESH' for o in imported),'cameras':sum(o.type=='CAMERA' for o in imported),'lights':sum(o.type=='LIGHT' for o in imported),'dimensions':[max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)],'base_z':min(p.z for p in points)})
manifest['glb_roundtrip']=checks;(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
bpy.context.window.scene=scene
aim((0,0,desk_top+.15),1.85)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D': area.spaces.active.region_3d.view_perspective='CAMERA'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'estudo-encantado.blend'))
result={'path':str(OUT),'assets':assets,'roundtrip':checks}
