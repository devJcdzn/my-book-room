"""Three thin rug shapes with a single non-overlapping mesh and no textures."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections');H=math.sqrt(2/3)
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Biblioteca rugs')
if previous:
    for obj in list(previous.objects):bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Biblioteca rugs');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard';scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Biblioteca world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
def mat(name,color):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=True
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)];rgb=[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in rgb]
    m.diffuse_color=(*rgb,1);p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*rgb,1);p.inputs['Roughness'].default_value=1;p.inputs['Specular IOR Level'].default_value=0
    return m
wine=mat('library_wine','92616B');cream=mat('library_parchment','D8C6A0');outline=bpy.data.materials['cozy_outline']
N=64;roots=[];assets=[]
def contour(shape,rx,ry,inset):
    if shape=='runner':
        radius=ry-inset;straight=rx-ry
        return [(radius*math.cos(i*math.tau/N)+(straight if math.cos(i*math.tau/N)>=0 else -straight),radius*math.sin(i*math.tau/N)) for i in range(N)]
    return [((rx-inset)*math.cos(i*math.tau/N),(ry-inset)*math.sin(i*math.tau/N)) for i in range(N)]
for shape,width,depth in [('round',2.4,2.4),('oval',3,2.2),('runner',3.2,1.2)]:
    name='library-'+shape+'-rug';vertices=[];faces=[];roles=[]
    # Rings: inner wine edge, cream outer edge, outline outside, bottom outside.
    for inset,z in [(.073,.026*H),(.018,.026*H),(0,.026*H),(0,.002*H)]:vertices += [(x,y,z) for x,y in contour(shape,width/2,depth/2,inset)]
    vertices += [(0,0,.026*H),(0,0,.002*H)];top=4*N;bottom=4*N+1
    for i in range(N):
        j=(i+1)%N
        faces.append((top,i,j));roles.append(0)
        for ring,role in [(0,1),(1,2)]:faces.append((ring*N+i,(ring+1)*N+i,(ring+1)*N+j,ring*N+j));roles.append(role)
        faces.append((2*N+i,3*N+i,3*N+j,2*N+j));roles.append(2)
        faces.append((bottom,3*N+j,3*N+i));roles.append(2)
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(vertices,[],faces)
    for m in (wine,cream,outline):mesh.materials.append(m)
    for p,role in zip(mesh.polygons,roles):p.material_index=role
    mesh.update();body=bpy.data.objects.new(name,mesh);scene.collection.objects.link(body)
    root=bpy.data.objects.new(name+'-root',None);scene.collection.objects.link(root);body.parent=root;roots.append(root)
    bpy.ops.object.select_all(action='DESELECT');root.select_set(True);body.select_set(True);bpy.context.view_layer.objects.active=body
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
    mesh.calc_loop_triangles();assets.append({'modelId':name,'file':name+'.glb','preview':name+'.png','shape':shape,'footprint':[width,depth],'height_tiles':.026,'triangles':len(mesh.loop_triangles),'bytes':(OUT/(name+'.glb')).stat().st_size,'material_primitives':3})
bpy.ops.object.camera_add(location=(5,-5,50**.5/3**.5));camera=bpy.context.object;camera.data.type='ORTHO';camera.data.ortho_scale=3.4;camera.rotation_euler=(-camera.location).to_track_quat('-Z','Y').to_euler();scene.camera=camera
for loc,energy in [((-3,-4,7),700),((4,-2,5),300)]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=energy;o.data.size=5;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
for root,asset in zip(roots,assets):
    for other in roots:
        for o in other.children:o.hide_render=other!=root
    scene.render.filepath=str(OUT/asset['preview']);bpy.ops.render.render(write_still=True)
for root in roots:
    for o in root.children:o.hide_render=False
(OUT/'library-manifest.json').write_text(json.dumps({'collection':'library','reference':'library-rugs-reference.png','assets':assets,'device_validation':'pending'},indent=2))
# Fixed base palette, adjusted only in luminance; repeat runs are idempotent.
for material in bpy.data.materials:
    base=material.name.split('.')[0]
    if base not in ('botanic_sage','botanic_back'):continue
    color,factor=('8FAD82',.88) if base=='botanic_sage' else ('899B78',.82)
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
    rgb=[(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)*factor for c in rgb]
    material.diffuse_color=(*rgb,1);material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*rgb,1)
botanic=json.loads((OUT/'manifest.json').read_text())
for asset in botanic['assets']:
    category=asset['modelId'].removeprefix('botanic-')
    if category not in ('bookcase','seat','rug','pillow'):continue
    botanic_scene=bpy.data.scenes['Botânica catalogue' if category=='bookcase' else 'Botânica furniture']
    bpy.context.window.scene=botanic_scene
    root=bpy.data.objects[asset['modelId']+'-root']
    bpy.ops.object.select_all(action='DESELECT');root.select_set(True)
    for obj in root.children:obj.select_set(True)
    bpy.context.view_layer.objects.active=root.children[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/asset['file']),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
    asset['bytes']=(OUT/asset['file']).stat().st_size
    for obj in botanic_scene.objects:
        if obj.type=='MESH':obj.hide_render=obj.parent!=root
    h=asset['height_tiles']*H;camera=botanic_scene.camera
    camera.location=(5,-5,h/2+50**.5/3**.5);camera.rotation_euler=(Vector((0,0,h/2))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=max(1.3,asset['footprint'][0]*1.5,h*1.3)
    botanic_scene.render.filepath=str(OUT/asset['preview']);bpy.ops.render.render(write_still=True)
    for obj in botanic_scene.objects:
        if obj.type=='MESH':obj.hide_render=False
botanic['contrast_revision']=1;(OUT/'manifest.json').write_text(json.dumps(botanic,indent=2))
preview=bpy.data.scenes['Botânica complete preview'];bpy.context.window.scene=preview
preview.render.filepath=str(OUT/'botanic-complete-room.png');bpy.ops.render.render(write_still=True)
bpy.context.window.scene=original;bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'library-collection.blend'));result={'assets':assets}
