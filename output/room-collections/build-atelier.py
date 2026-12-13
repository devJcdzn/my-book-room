"""Ateliê furniture in the approved room scale."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections');H=math.sqrt(2/3)
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Ateliê furniture')
if previous:
    for o in list(previous.objects):bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Ateliê furniture');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard'
scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Ateliê furniture world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
def mat(name,color):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=True
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)];rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    rgb=[v*.88 for v in rgb] if name=='botanic_sage' else rgb
    m.diffuse_color=(*rgb,1);shader=m.node_tree.nodes['Principled BSDF'];shader.inputs['Base Color'].default_value=(*rgb,1);shader.inputs['Roughness'].default_value=1;shader.inputs['Specular IOR Level'].default_value=0
    return m
wood=mat('atelier_wood','C89E68');fabric=mat('atelier_fabric','EEE1C9');clay=mat('atelier_clay','C08A72');glass=mat('atelier_glass','BFD0CA')
parts=[];feet=[]
def box(loc,dims,material,radius=.008,segments=1):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.dimensions=(dims[0],dims[1],dims[2]*H);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('Soft edge','BEVEL');b.width=radius;b.segments=segments;
    if radius: bpy.ops.object.modifier_apply(modifier=b.name)
    else: o.modifiers.remove(b)
    o.data.materials.append(material);parts.append(o);return o
def cone(loc,r1,r2,height,material):
    bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=r1,radius2=r2,depth=height*H,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.data.materials.append(material);parts.append(o)
manifest=json.loads((OUT/'library-furniture-manifest.json').read_text());assets=[];roots=[];prefix='atelier'
requested={'atelier-desk','atelier-seat','atelier-bookcase','atelier-lamp','atelier-window','atelier-frame','atelier-pillow'}
def finish(category,footprint,height):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();body=bpy.context.object;name=prefix+'-'+category;body.name=name
    scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    if category in ('bookcase', 'window'):
        sx,sy=(1,1) if category=='bookcase' else (1.4/1.56,.15/.23)
        for v in body.data.vertices: v.co.x*=sx;v.co.y*=sy
        footprint=[1.6,.6] if category=='bookcase' else [1.4,.15]
    body.data.update()
    verts=[]
    for v in body.data.vertices:
        co=v.co+v.normal*.018;co.z=max(.004,co.z);verts.append(co)
    faces=[tuple(reversed(p.vertices[:])) for p in body.data.polygons]
    for x,y in feet:
        points=[Vector((x+dx,y+dy,.006)) for dx,dy in [(-.062,-.062),(.062,-.062),(.062,.062),(-.062,.062)]]
        start=len(verts)
        for i,p in enumerate(points):
            tangent=(points[(i+1)%4]-points[(i-1)%4]).normalized();radial=tangent.cross(Vector((0,0,1))).normalized()
            for j in range(6):verts.append(p+.006*(radial*math.cos(j*math.tau/6)+Vector((0,0,math.sin(j*math.tau/6)))))
        for i in range(4):
            for j in range(6):faces.append((start+i*6+j,start+((i+1)%4)*6+j,start+((i+1)%4)*6+(j+1)%6,start+i*6+(j+1)%6))
    if category=='lamp':
        start=len(verts)
        for i in range(20):
            a=i*math.tau/20
            for j in range(6):
                b=j*math.tau/6;r=.036+.007*math.cos(b)
                verts.append(Vector((r*math.cos(a),r*math.sin(a),.08*H+.004+.007*math.sin(b))))
        for i in range(20):
            for j in range(6):faces.append((start+i*6+j,start+((i+1)%20)*6+j,start+((i+1)%20)*6+(j+1)%6,start+i*6+(j+1)%6))
    mesh=bpy.data.meshes.new(name+'-outline');mesh.from_pydata(verts,[],faces);mesh.materials.append(bpy.data.materials['cozy_outline']);mesh.update();hull=bpy.data.objects.new(name+'-outline',mesh);scene.collection.objects.link(hull)
    root=bpy.data.objects.new(name+'-root',None);scene.collection.objects.link(root);body.parent=root;hull.parent=root;roots.append(root)
    if name not in requested:
        parts.clear();feet.clear();return root
    bpy.ops.object.select_all(action='DESELECT')
    for o in (body,hull,root):o.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
    for o in (body,hull):o.data.calc_loop_triangles()
    assets.append({'modelId':name,'file':name+'.glb','preview':name+'.png','footprint':footprint,'height_tiles':height,'triangles':sum(len(o.data.loop_triangles) for o in (body,hull)),'bytes':(OUT/(name+'.glb')).stat().st_size})
    # Keep collision data aligned with the exported geometry, including the outline.
    points=sorted(set((round(v.co.x,6),round(-v.co.y,6)) for obj in (body,hull) for v in obj.data.vertices))
    def cross(o,a,b):return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    lower=[];upper=[]
    for chain,ordered in ((lower,points),(upper,reversed(points))):
        for point in ordered:
            while len(chain)>=2 and cross(chain[-2],chain[-1],point)<=1e-7:chain.pop()
            chain.append(point)
    manifest.setdefault('collisionFootprints',{})[name]=lower[:-1]+upper[:-1]
    parts.clear();feet.clear()
    return root


# Writing desk with a single side drawer.
box((0,0,1.15),(1.8,1,.1),wood,.035,3)
for x in (-.75,.75):
    for y in (-.35,.35):box((x,y,.55),(.12,.12,1.1),wood,.006);feet.append((x,y))
for y in (-.35,.35):box((0,y,1.04),(1.5,.06,.12),wood,.006)
box((-.46,-.31,.98),(.53,.16,.19),wood,.009)
box((-.46,-.405,.98),(.12,.025,.026),clay,.004)
finish('desk',[1.8,1],1.2)
# Chair: one curved wooden back, warm cream cushion.
box((0,0,.63),(.75,.8,.1),wood,.028,2)
box((0,-.03,.705),(.67,.67,.09),fabric,.03,2)
for x in (-.27,.27):
    for y in (-.27,.27):box((x,y,.29),(.12,.12,.58),wood,.006);feet.append((x,y))
    box((x,.27,.94),(.08,.08,.58),wood,.006)
verts=[];N=9
for z in (1.10,1.55):
    for thickness in (-.045,.045):
        for i in range(N):
            x=-.375+i*.75/(N-1);verts.append((x,.32-.08*(x/.375)**2+thickness,z*H))
faces=[]
for i in range(N-1):
    faces.extend([(i,i+1,i+1+2*N,i+2*N),(i+N,i+3*N,i+1+3*N,i+1+N),(i,i+N,i+1+N,i+1),(i+2*N,i+1+2*N,i+1+3*N,i+3*N)])
faces.extend([(0,2*N,3*N,N),(N-1,2*N-1,4*N-1,3*N-1)])
mesh=bpy.data.meshes.new('Curved atelier back');mesh.from_pydata(verts,[],faces);mesh.materials.append(wood);mesh.update()
o=bpy.data.objects.new('Curved atelier back',mesh);scene.collection.objects.link(o);parts.append(o)
finish('seat',[.75,.8],1.55)
# Staggered niches: division at -0.24 / +0.24 on alternating levels.
box((0,.265,1.3),(1.6,.055,2.6),wood,.006)
for x in (-.74,.74):box((x,0,1.3),(.12,.6,2.6),wood,.01)
for z in (.08,.71,1.34,1.97,2.55):box((0,0,z),(1.36,.6,.1),wood,.009)
for level in range(4):box((-.24 if level%2==0 else .24,0,.395+level*.63),(.07,.53,.53),wood,.006)
finish('bookcase',[1.6,.6],2.6)
# Soft dome shade rather than another conical bell.
cone((0,0,.04),.27,.24,.08,clay)
cone((0,0,1.055),.034,.034,1.95,wood)
profile=[(2.03,.30),(2.08,.34),(2.23,.33),(2.38,.25),(2.48,.10),(2.50,.025)];N=24
verts=[(r*math.cos(i*math.tau/N),r*math.sin(i*math.tau/N),z*H) for z,r in profile for i in range(N)]
faces=[tuple(reversed(range(N))),tuple(range((len(profile)-1)*N,len(profile)*N))]
for j in range(len(profile)-1):
    for i in range(N):faces.append((j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i))
mesh=bpy.data.meshes.new('Atelier rounded shade');mesh.from_pydata(verts,[],faces);mesh.materials.append(fabric);mesh.update()
for face in list(mesh.polygons)[2:]:face.use_smooth=True
obj=bpy.data.objects.new('Atelier rounded shade',mesh);scene.collection.objects.link(obj);parts.append(obj)
finish('lamp',[.65,.65],2.5)
box((0,0,.025),(1,.8,.05),clay,.02,2);box((0,0,.075),(.97,.77,.09),fabric,.035,3)
finish('pillow',[1,.8],.12)
def ring(width,height,opening_width,opening_height,depth,material):
    outer=[(-width/2,0),(width/2,0),(width/2,height),(-width/2,height)]
    inner=[(-opening_width/2,(height-opening_height)/2),(opening_width/2,(height-opening_height)/2),(opening_width/2,(height+opening_height)/2),(-opening_width/2,(height+opening_height)/2)]
    verts=[(x,y,z*H) for y in (-depth/2,depth/2) for loop in (outer,inner) for x,z in loop];faces=[]
    for i in range(4):
        j=(i+1)%4;faces.extend([(i,j,j+4,i+4),(i+8,i+12,j+12,j+8),(i,i+8,j+8,j),(i+4,j+4,j+12,i+12)])
    mesh=bpy.data.meshes.new('Continuous atelier ring');mesh.from_pydata(verts,[],faces);mesh.materials.append(material);mesh.update()
    obj=bpy.data.objects.new('Continuous atelier ring',mesh);scene.collection.objects.link(obj);parts.append(obj)
ring(1.56,1.2,1.44,1.08,.13,wood)
box((0,.02,.6),(1.44,.025,1.08),glass,0)
box((0,-.035,.035),(1.56,.19,.07),wood,.006)
finish('window',[1.4,.15],1.2)
ring(.65,.85,.58,.78,.15,wood)
box((0,.025,.425),(.58,.015,.78),fabric,0)
finish('frame',[.65,.08],.85)
# Catalogue-only rugs reuse the approved geometry and change materials.
for shape,source_scene,source_name,size in [('rectangle','Botânica furniture','botanic-rug-root',[3,2.4]),('round','Biblioteca rugs','library-round-rug-root',[2.4,2.4]),('oval','Biblioteca rugs','library-oval-rug-root',[3,2.2]),('runner','Biblioteca rugs','library-runner-rug-root',[3.2,1.2])]:
    source=next(o for o in bpy.data.scenes[source_scene].objects if o.type=='EMPTY' and o.name.startswith(source_name))
    name='atelier-rug' if shape=='rectangle' else 'atelier-'+shape+'-rug'
    root=bpy.data.objects.new(name+'-root',None);scene.collection.objects.link(root);roots.append(root)
    for child in source.children:
        obj=child.copy();obj.data=child.data.copy();scene.collection.objects.link(obj);obj.parent=root;obj.hide_render=False
        for index,material in enumerate(obj.data.materials):
            role=material.name.split('.')[0]
            if role in ('botanic_sage','library_wine'):obj.data.materials[index]=clay
            elif role in ('botanic_cream','library_parchment'):obj.data.materials[index]=fabric
    assets.append({'modelId':name,'preview':name+'.png','footprint':size,'height_tiles':.026,'shared_geometry':True})
bpy.ops.object.camera_add();camera=bpy.context.object;camera.data.type='ORTHO';scene.camera=camera
for loc,energy in [((-3,-4,7),900),((4,-2,5),450)]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=energy;o.data.size=5;o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
for asset in assets:
    root=next(root for root in roots if root.name.startswith(asset['modelId']+'-root'))
    for other in roots:
        for obj in other.children:obj.hide_render=other!=root
    h=asset['height_tiles']*H
    camera.location=(5,-7,h/2+math.sqrt(74)/math.sqrt(3));camera.rotation_euler=(Vector((0,0,h/2))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=max(1.3,asset['footprint'][0]*1.5,h*1.3)
    scene.render.filepath=str(OUT/asset['preview']);bpy.ops.render.render(write_still=True)
for root in roots:
    for obj in root.children:obj.hide_render=False
for asset in assets:
    if not asset.get('shared_geometry'):continue
    root=next(root for root in roots if root.name.startswith(asset['modelId']+'-root'))
    points=sorted(set((round(v.co.x,6),round(-v.co.y,6)) for obj in root.children if obj.type=='MESH' for v in obj.data.vertices))
    lower=[];upper=[]
    def cross(o,a,b):return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    for chain,ordered in ((lower,points),(upper,reversed(points))):
        for point in ordered:
            while len(chain)>=2 and cross(chain[-2],chain[-1],point)<=1e-7:chain.pop()
            chain.append(point)
    manifest.setdefault('collisionFootprints',{})[asset['modelId']]=lower[:-1]+upper[:-1]
manifest['assets']=[a for a in manifest['assets'] if not a['modelId'].startswith('atelier-')]+[a for a in assets if 'file' in a]
(OUT/'library-furniture-manifest.json').write_text(json.dumps(manifest,indent=2))
(OUT/'atelier-manifest.json').write_text(json.dumps({'collection':'atelier','assets':assets},indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'atelier-collection.blend'));result={'assets':assets}
