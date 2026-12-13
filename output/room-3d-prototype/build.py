"""Cozy sprite reconstruction. Blender --background --factory-startup --python build.py."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT = Path(__file__).resolve().parent
H = math.sqrt(2/3)
# This script runs in an isolated factory-startup process, not an open user file.
scene = bpy.context.scene
scene.name = 'Cozy Sprite Prototype'
for obj in list(scene.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1000
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Cozy World')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.8,.8,.8,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .7
palette = {'cozy_wood':'E7AE69', 'cozy_fabric':'F3E3BC', 'cozy_leaf':'75975A', 'cozy_ceramic':'EEDBB5', 'cozy_soil':'62482F', 'cozy_rug':'8E8492', 'cozy_border':'DEC39D', 'cozy_cushion':'778DAF', 'cozy_wall_left':'24293B', 'cozy_wall_right':'30374D', 'cozy_floor':'E4D3B6', 'book_cover':'698D68', 'book_spine':'587B59', 'book_pages':'F5E8C8', 'cozy_outline':'3C2B22', 'art_terracotta':'C98252'}
materials={}
for name, hexcolor in palette.items():
    srgb=tuple(int(hexcolor[i:i+2],16)/255 for i in (0,2,4))
    rgb=tuple(c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4 for c in srgb)
    mat=bpy.data.materials.new(name); mat.diffuse_color=(*rgb,1); mat.use_nodes=True
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=(*rgb,1)
    bsdf.inputs['Roughness'].default_value=1
    bsdf.inputs['Specular IOR Level'].default_value=0
    mat.use_backface_culling=True
    materials[name]=mat
materials['cozy_outline'].node_tree.nodes.clear()
nodes=materials['cozy_outline'].node_tree.nodes
em=nodes.new('ShaderNodeEmission'); em.inputs[0].default_value=(.045,.025,.015,1)
output=nodes.new('ShaderNodeOutputMaterial')
materials['cozy_outline'].node_tree.links.new(em.outputs[0],output.inputs[0])
parts=[]; assets=[]
def finish(obj, name, role):
    obj.name=name
    for col in list(obj.users_collection): col.objects.unlink(obj)
    scene.collection.objects.link(obj)
    obj.data.materials.append(materials[role])
    parts.append(obj)
    return obj
def box(name, loc, dims, role='cozy_wood', radius=.015):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],loc[1],loc[2]*H))
    obj=finish(bpy.context.object,name,role)
    obj.dimensions=(dims[0],dims[1],dims[2]*H)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if radius:
        mod=obj.modifiers.new('Soft corners','BEVEL');mod.width=radius;mod.segments=3
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj
def cone(name, loc, radius1, radius2, depth, role):
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=radius1,radius2=radius2,depth=depth*H,location=(loc[0],loc[1],loc[2]*H))
    return finish(bpy.context.object,name,role)
def sphere(name,loc,dims,role):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=(loc[0],loc[1],loc[2]*H))
    obj=finish(bpy.context.object,name,role);obj.scale=(dims[0]/2,dims[1]/2,dims[2]*H/2)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    for polygon in obj.data.polygons: polygon.use_smooth=True
    return obj
def start(): parts.clear()
def end(name, footprint, height, physics='static'):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts: obj.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    body=bpy.context.object;body.name=name
    # Apply origin at local support plane before export.
    scene.cursor.location=(0,0,0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    body.data.update()
    verts=[v.co+v.normal*.02 for v in body.data.vertices]
    faces=[tuple(reversed(p.vertices[:])) for p in body.data.polygons]
    mesh=bpy.data.meshes.new(name+'_outline');mesh.from_pydata(verts,[],faces);mesh.update()
    hull=bpy.data.objects.new(name+'_outline',mesh);scene.collection.objects.link(hull)
    hull.data.materials.append(materials['cozy_outline'])
    hull['visual_only']=True
    root=bpy.data.objects.new(name+'_root',None);scene.collection.objects.link(root)
    body.parent=root;hull.parent=root
    root['footprint']=list(footprint);root['height_tiles']=height;root['collider']='box';root['physics']=physics
    body.data.calc_loop_triangles();hull.data.calc_loop_triangles()
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (root,body,hull):obj.select_set(True)
    bpy.context.view_layer.objects.active=body
    path=OUT/'glb'/f'{name}.glb'
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_extras=True,export_animations=False,export_cameras=False,export_lights=False)
    assets.append({'name':name,'file':'glb/'+path.name,'footprint':list(footprint),'height_tiles':height,'triangles':len(body.data.loop_triangles)+len(hull.data.loop_triangles),'materials':[m.name for m in body.data.materials]+['cozy_outline'],'bytes':path.stat().st_size,'physics':physics,'root':root})
    return root
start()
box('top',(0,0,1.15),(1.8,1,.1))
for x in (-.75,.75):
    for y in (-.35,.35):box('leg',(x,y,.55),(.12,.12,1.1),radius=.008)
table=end('mesa',(1.8,1),1.2)
start()
box('seat',(0,0,.65),(.75,.7,.1),'cozy_fabric',.035)
for x in (-.28,.28):
    for y in (-.26,.26):box('leg',(x,y,.3),(.09,.09,.6),radius=.008)
for x in (-.28,.28):box('back_support',(x,.26,1.02),(.08,.08,.95))
box('backrest',(0,.27,1.3),(.72,.1,.5),'cozy_fabric',.065)
chair=end('cadeira',(.75,.8),1.55)
start()
box('base',(0,0,.04),(.6,.6,.08))
cone('stem',(0,0,1.06),.035,.035,2,'cozy_wood')
cone('shade',(0,0,2.23),.35,.2,.54,'cozy_fabric')
lamp=end('luminaria',(.65,.65),2.5)
start()
cone('pot',(0,0,.17),.18,.25,.34,'cozy_ceramic')
cone('soil',(0,0,.342),.22,.22,.008,'cozy_soil')
for i in range(6):
    angle=i*math.tau/6
    leaf=sphere('leaf',(math.cos(angle)*.13,math.sin(angle)*.13,.5),(.13,.32,.48),'cozy_leaf')
    leaf.rotation_euler=(.35*math.sin(angle),.35*math.cos(angle),angle)
plant=end('planta',(.5,.5),.75)
start()
box('rug',(0,0,.01),(3,2.4,.02),'cozy_border',.007)
box('rug_center',(0,0,.023),(2.84,2.24,.006),'cozy_rug',.002)
rug=end('tapete',(3,2.4),.026)
start()
for x in (-.76,.76):box('side',(x,0,1.3),(.08,.6,2.6),radius=.01)
box('back',(0,.27,1.3),(1.44,.06,2.6),radius=.005)
for z in (.04,.67,1.3,1.93,2.56):box('shelf',(0,0,z),(1.44,.6,.08),radius=.01)
shelf=end('estante',(1.6,.6),2.6)
start()
box('frame',(0,0,.425),(.65,.06,.85),radius=.018)
box('paper',(0,-.035,.425),(.55,.012,.75),'book_pages',.01)
box('abstract',( -.12,-.045,.61),(.2,.008,.28),'art_terracotta',.05)
box('abstract',( .12,-.045,.25),(.24,.008,.3),'cozy_leaf',.05)
picture=end('quadro',(.65,.06),.85)
start()
box('pages',(0,0,.03),(.33,.23,.044),'book_pages',.003)
for z in (.004,.056):box('cover',(0,0,z),(.35,.25,.008),'book_cover',.003)
box('spine',(-.171,0,.03),(.008,.25,.06),'book_spine',.003)
book=end('livro',(.35,.25),.06,'dynamic_book')
start()
box('cushion',(0,0,.06),(1,.8,.12),'cozy_cushion',.045)
cushion=end('almofada',(1,.8),.12)
start()
box('floor',(0,0,-.04),(6,6,.08),'cozy_floor',.008)
for y in [i*.5 for i in range(-5,6)]:box('plank_seam',(0,y,.001),(6,.009,.002),'cozy_border',0)
floor=end('piso',(6,6),.08)
for name,role in [('parede-esquerda','cozy_wall_left'),('parede-direita','cozy_wall_right')]:
    start()
    box('wall',(0,0,1.6),(6,.08,3.2),role,.008)
    for z in (.045,3.18):box('trim',(0,-.005,z),(6,.1,.06),'cozy_outline',.005)
    wall=end(name,(6,.08),3.2)
# Arrange a representative scene. Assets remain support-origin based.
positions={'mesa':(0,-.25,0),'cadeira':(-.45,-1.3,0),'luminaria':(-1.9,1.9,0),'planta':(.4,-.1,1.2),'tapete':(0,-.5,.005),'estante':(1.8,2.55,0),'quadro':(-.4,2.94,1.9),'livro':(-.3,-.25,1.2),'almofada':(1.8,-2.1,0),'piso':(0,0,0),'parede-esquerda':(-3,0,0),'parede-direita':(0,3,0)}
for asset in assets:
    root=asset['root'];x,y,z=positions[asset['name']];root.location=(x,y,z*H)
    if asset['name']=='parede-esquerda':root.rotation_euler.z=math.pi/2
# Simple static support colliders and one dynamic book for Blender rehearsal.
for name,loc,dims in [('floor_support',(0,0,-.08),(6,6,.08)),('table_support',(0,-.25,1.15),(1.8,1,.1))]:
    start();obj=box(name,loc,dims,'cozy_outline',0);obj.hide_render=True
    bpy.context.view_layer.objects.active=obj
    bpy.ops.rigidbody.object_add();obj.rigid_body.type='PASSIVE';obj.rigid_body.collision_shape='BOX'
book_body=bpy.data.objects['livro'];bpy.ops.object.select_all(action='DESELECT');book_body.select_set(True);bpy.context.view_layer.objects.active=book_body
bpy.ops.rigidbody.object_add();book_body.rigid_body.mass=.15;book_body.rigid_body.collision_shape='BOX';book_body.rigid_body.friction=.65;book_body.rigid_body.restitution=.08;book_body.rigid_body.kinematic=True
book_body['physics_note']='Kinematic in saved layout; disable kinematic and raise to rehearse. GLB exports before physics.'
bpy.ops.object.camera_add(location=(9,-9,8.05))
camera=bpy.context.object
for col in list(camera.users_collection):col.objects.unlink(camera)
scene.collection.objects.link(camera)
target=Vector((0,0,.7));camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO';camera.data.ortho_scale=9.6;scene.camera=camera
bpy.ops.object.light_add(type='AREA',location=(-3,-4,8))
light=bpy.context.object
for col in list(light.users_collection):col.objects.unlink(light)
scene.collection.objects.link(light);light.data.energy=450;light.data.shape='DISK';light.data.size=6
light.rotation_euler=(Vector((0,0,0))-light.location).to_track_quat('-Z','Y').to_euler()
manifest={'status':'prototype; mobile performance unverified','camera':{'projection':'orthographic','elevation_degrees':30,'azimuth_degrees':45},'vertical_unit':H,'cat':'2D only; no cat mesh or GLB','assets':[{k:v for k,v in a.items() if k!='root'} for a in assets]}
manifest['totals']={'triangles':sum(a['triangles'] for a in assets),'bytes':sum(a['bytes'] for a in assets)}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'cozy-room.blend'))
scene.render.filepath=str(OUT/'comparison.png')
bpy.ops.render.render(write_still=True)
print(json.dumps(manifest['totals']))
