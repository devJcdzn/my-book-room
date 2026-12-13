"""Observatório furniture in the approved room scale."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections');H=math.sqrt(2/3)
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Observatório furniture')
if previous:
    for o in list(previous.objects):bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Observatório furniture');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard'
scene.render.resolution_x=256;scene.render.resolution_y=256;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Observatório furniture world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
def mat(name,color):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=True
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)];rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    rgb=[v*.88 for v in rgb] if name=='botanic_sage' else rgb
    m.diffuse_color=(*rgb,1);shader=m.node_tree.nodes['Principled BSDF'];shader.inputs['Base Color'].default_value=(*rgb,1);shader.inputs['Roughness'].default_value=1;shader.inputs['Specular IOR Level'].default_value=0
    return m
wood=mat('observatory_wood','B89A61');fabric=mat('observatory_fabric','EEE6D3');clay=mat('observatory_clay','34465E');glass=mat('observatory_glass','B9CED8')
top=mat('observatory_top','34465E');back=mat('observatory_back','34465E')
parts=[];feet=[]
def box(loc,dims,material,radius=.008,segments=1):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.dimensions=(dims[0],dims[1],dims[2]*H);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('Soft edge','BEVEL');b.width=radius;b.segments=segments;
    if radius: bpy.ops.object.modifier_apply(modifier=b.name)
    else: o.modifiers.remove(b)
    o.data.materials.append(material);parts.append(o);return o
def cone(loc,r1,r2,height,material):
    bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=r1,radius2=r2,depth=height*H,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.data.materials.append(material);parts.append(o)
manifest=json.loads((OUT/'library-furniture-manifest.json').read_text());assets=[];roots=[];prefix='observatory'
requested={'observatory-desk','observatory-seat','observatory-bookcase','observatory-lamp','observatory-window','observatory-frame','observatory-pillow'}
def finish(category,footprint,height):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();body=bpy.context.object;name=prefix+'-'+category;body.name=name
    scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    if category == 'bookcase':
        sx,sy=(1,1) if category=='bookcase' else (1.4/1.56,.15/.23)
        for v in body.data.vertices: v.co.x*=sx;v.co.y*=sy
        footprint=[1.6,.6]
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


# Dimensions in tiles: desk 1.8 x 1 x 1.2; seat .85 x .85 x 1.45;
# shelf 1.6 x .6 x 2.6; lamp .65 x .65 x 2.5; circular window 1.2;
# round cushion diameter 1, height .12. Pivots stay at the floor/support.
def tube(points,radius,material):
    curve=bpy.data.curves.new('Observatory curve','CURVE');curve.dimensions='3D';curve.resolution_u=1;curve.bevel_depth=radius;curve.bevel_resolution=2
    spline=curve.splines.new('POLY');spline.points.add(len(points)-1)
    for p,co in zip(spline.points,points):p.co=(*co,1)
    obj=bpy.data.objects.new('Observatory curve',curve);scene.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj;bpy.ops.object.convert(target='MESH');obj=bpy.context.object;obj.data.materials.append(material);parts.append(obj);return obj
def sphere(loc,dims,material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.scale=(dims[0]/2,dims[1]/2,dims[2]*H/2);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(material)
    for f in o.data.polygons:f.use_smooth=True
    parts.append(o)
# Rounded brass-edged desk and restrained drawer.
box((0,0,1.15),(1.8,1,.1),top,.07,5)
box((0,0,1.08),(1.65,.85,.05),wood,.035,4)
for x in (-.71,.71):
    for y in (-.3,.3):
        tube([(x+.045*math.sin(i*math.pi/12),y,(.07+i*.99/12)*H) for i in range(13)],.055,wood)
box((-.42,-.3,.985),(.55,.22,.14),clay,.018,3)
box((-.42,-.42,.985),(.14,.022,.025),wood,.008,3)
finish('desk',[1.8,1],1.2)
# Enveloping crescent back: one continuous curved shell.
box((0,-.045,.61),(.85,.8,.12),wood,.07,5)
box((0,-.09,.72),(.7,.62,.13),fabric,.07,5)
for x in (-.29,.29):
    for y in (-.26,.26):box((x,y,.28),(.11,.11,.56),wood,.015,3)
N=24;verts=[]
for z in (.68,1.45):
    for r in (.345,.425):
        for i in range(N+1):
            a=i*math.pi/N;verts.append((r*math.cos(a),r*math.sin(a)-.04,z*H))
K=N+1;faces=[]
for i in range(N):
    faces.extend([(i,i+1,i+1+K,i+K),(i+2*K,i+3*K,i+1+3*K,i+1+2*K),(i,i+2*K,i+1+2*K,i+1),(i+K,i+1+K,i+1+3*K,i+3*K)])
faces.extend([(0,K,3*K,2*K),(N,N+2*K,N+3*K,N+K)])
mesh=bpy.data.meshes.new('Crescent back');mesh.from_pydata(verts,[],faces);mesh.materials.append(back);mesh.update();o=bpy.data.objects.new('Crescent back',mesh);scene.collection.objects.link(o);parts.append(o)
finish('seat',[.85,.85],1.45)
# Arched crown above full-width shelves; upper niche split off-centre.
box((0,.265,1.15),(1.6,.055,2.3),clay,.008,2)
for x in (-.74,.74):box((x,0,1.15),(.12,.6,2.3),wood,.012,3)
for z in (.08,.71,1.34,1.97):box((0,0,z),(1.36,.6,.1),wood,.01,2)

# Arch is shallow to retain the compact minimalist silhouette.
profile=[(-.8,2.27),(.8,2.27)]+[(.8*math.cos(i*math.pi/24),2.31+.25*math.sin(i*math.pi/24)) for i in range(25)]
K=len(profile);verts=[(x,y,z*H) for y in (-.3,.3) for x,z in profile]
faces=[tuple(range(K)),tuple(reversed(range(K,2*K)))]
for i in range(K):faces.append((i,i+K,(i+1)%K+K,(i+1)%K))
mesh=bpy.data.meshes.new('Continuous arched crown');mesh.from_pydata(verts,[],faces);mesh.materials.append(wood);mesh.update()
o=bpy.data.objects.new('Continuous arched crown',mesh);scene.collection.objects.link(o);parts.append(o)
finish('bookcase',[1.6,.6],2.6)
cone((0,0,.045),.27,.27,.09,clay)
tube([(0,0,.09*H),(0,0,1.8*H)]+[(.19*(1-math.cos(i*math.pi/24)),0,(1.8+.36*math.sin(i*math.pi/24))*H) for i in range(1,13)],.027,wood)
sphere((.19,0,2.22),(.48,.48,.55),fabric)
finish('lamp',[.65,.65],2.5)
cone((0,0,.06),.5,.5,.12,clay)
for a in range(8):
    angle=a*math.tau/8
    tube([(r*math.cos(angle),r*math.sin(angle),.121*H) for r in (.40,.46)],.003,fabric)
finish('pillow',[1,1],.12)
# Continuous circular brass ring with the glass recessed behind it.
N=48;verts=[]
for y in (-.06,.06):
    for r in (.6,.52):
        for i in range(N):
            a=i*math.tau/N;verts.append((r*math.cos(a),y,.75*H+r*math.sin(a)))
faces=[]
for i in range(N):
    j=(i+1)%N;faces.extend([(i,j,j+N,i+N),(i+2*N,i+3*N,j+3*N,j+2*N),(i,i+2*N,j+2*N,j),(i+N,j+N,j+3*N,i+3*N)])
mesh=bpy.data.meshes.new('Circular window ring');mesh.from_pydata(verts,[],faces);mesh.materials.append(wood);mesh.update();o=bpy.data.objects.new('Circular window ring',mesh);scene.collection.objects.link(o);parts.append(o)
bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.523,depth=.012,location=(0,.035,.75*H),rotation=(math.pi/2,0,0));o=bpy.context.object;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(glass);parts.append(o)
finish('window',[1.2,.15],1.5)
# Slim recessed image frame keeps the existing art placement contract.
for x in (-.305,.305):box((x,0,.425),(.04,.12,.85),wood,.006,2)
for z in (.02,.83):box((0,0,z),(.57,.12,.04),wood,.006,2)
box((0,.025,.425),(.58,.015,.78),clay,0)
finish('frame',[.65,.12],.85)
# Catalogue-only rugs reuse the approved geometry and change materials.
for shape,source_scene,source_name,size in [('rectangle','Botânica furniture','botanic-rug-root',[3,2.4]),('round','Biblioteca rugs','library-round-rug-root',[2.4,2.4]),('oval','Biblioteca rugs','library-oval-rug-root',[3,2.2]),('runner','Biblioteca rugs','library-runner-rug-root',[3.2,1.2])]:
    source=next(o for o in bpy.data.scenes[source_scene].objects if o.type=='EMPTY' and o.name.startswith(source_name))
    name='observatory-rug' if shape=='rectangle' else 'observatory-'+shape+'-rug'
    root=bpy.data.objects.new(name+'-root',None);scene.collection.objects.link(root);roots.append(root)
    for child in source.children:
        obj=child.copy();obj.data=child.data.copy();scene.collection.objects.link(obj);obj.parent=root;obj.hide_render=False
        for index,material in enumerate(obj.data.materials):
            role=material.name.split('.')[0]
            if role in ('botanic_sage','library_wine'):obj.data.materials[index]=clay
            elif role in ('botanic_cream','library_parchment'):obj.data.materials[index]=fabric
    parts.clear();feet.clear()
    # Thin orbital stitching sits above the cloth, away from depth conflicts.
    for rx,ry in ((size[0]*.26,size[1]*.26),(size[0]*.34,size[1]*.34)):
        tube([(rx*math.cos(i*math.tau/64),ry*math.sin(i*math.tau/64),.031*H) for i in range(65)],.004,wood)
    for obj in parts:obj.parent=root
    parts.clear()
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [root,*root.children]:obj.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
    assets.append({'modelId':name,'file':name+'.glb','preview':name+'.png','footprint':size,'height_tiles':.04,'shared_geometry':True})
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
manifest['assets']=[a for a in manifest['assets'] if not a['modelId'].startswith('observatory-')]+[a for a in assets if 'file' in a]
(OUT/'library-furniture-manifest.json').write_text(json.dumps(manifest,indent=2))
(OUT/'observatory-manifest.json').write_text(json.dumps({'collection':'observatory','assets':assets},indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'observatory-collection.blend'));result={'assets':assets}
