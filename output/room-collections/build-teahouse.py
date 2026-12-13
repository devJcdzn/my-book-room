"""Casa de Chá furniture in the approved room scale."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections');H=math.sqrt(2/3)
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Casa de Chá furniture')
if previous:
    for o in list(previous.objects):bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Casa de Chá furniture');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard'
scene.render.resolution_x=256;scene.render.resolution_y=256;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Casa de Chá furniture world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
def mat(name,color):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=True
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)];rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    rgb=[v*.88 for v in rgb] if name=='botanic_sage' else rgb
    m.diffuse_color=(*rgb,1);shader=m.node_tree.nodes['Principled BSDF'];shader.inputs['Base Color'].default_value=(*rgb,1);shader.inputs['Roughness'].default_value=1;shader.inputs['Specular IOR Level'].default_value=0
    return m
wood=mat('teahouse_wood','9A734D');fabric=mat('teahouse_fabric','EEE5CF');clay=mat('teahouse_clay','8C9275');glass=mat('teahouse_glass','D4D8C8')
recess=mat('teahouse_recess','756347')
parts=[];feet=[]
def box(loc,dims,material,radius=.008,segments=1):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.dimensions=(dims[0],dims[1],dims[2]*H);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('Soft edge','BEVEL');b.width=radius;b.segments=segments;
    if radius: bpy.ops.object.modifier_apply(modifier=b.name)
    else: o.modifiers.remove(b)
    o.data.materials.append(material);parts.append(o);return o
def cone(loc,r1,r2,height,material):
    bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=r1,radius2=r2,depth=height*H,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.data.materials.append(material);parts.append(o)
manifest=json.loads((OUT/'library-furniture-manifest.json').read_text());assets=[];roots=[];prefix='teahouse'
requested={'teahouse-desk','teahouse-seat','teahouse-bookcase','teahouse-lamp','teahouse-window','teahouse-frame','teahouse-pillow'}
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
                b=j*math.tau/6;r=.07+.007*math.cos(b)
                verts.append(Vector((r*math.cos(a),r*math.sin(a),.12*H+.004+.007*math.sin(b))))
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
# Casa de Chá: same outline .018 and H as approved collections.
# All pivots on support plane. Warm wood fixed; sage fabrics editable.
# Desk 1.8 x 1 x .65: thick top and two low trestle feet.
box((0,0,.59),(1.8,1,.12),wood,.045,4)
for x in (-.65,.65):
    box((x,0,.27),(.14,.72,.54),wood,.016,3)
    box((x,0,.065),(.34,.82,.13),wood,.018,3)
box((0,.12,.31),(1.25,.075,.1),wood,.01,2)
finish('desk',[1.8,1],.65)
# Floor chair: low fabric cushion in a gently curved wooden back.
box((0,-.035,.08),(.84,.84,.16),wood,.045,4)
box((0,-.06,.22),(.73,.69,.15),clay,.065,5)
# Curved back follows one continuous profile, no crossing ornaments.
N=16;verts=[]
for y in (.30,.39):
    for i in range(N+1):
        x=-.42+.84*i/N
        verts.extend([(x,y,.16*H),(x,y,(.87-.12*(x/.42)**2)*H)])
K=2*(N+1);faces=[]
for i in range(N):
    a=2*i;faces.extend([(a,a+2,a+3,a+1),(a+K,a+K+1,a+K+3,a+K+2),(a+1,a+3,a+K+3,a+K+1),(a,a+K,a+K+2,a+2)])
faces.extend([(0,1,K+1,K),(K-2,2*K-2,2*K-1,K-1)])
mesh=bpy.data.meshes.new('Curved floor chair');mesh.from_pydata(verts,[],faces);mesh.materials.append(wood);mesh.update()
o=bpy.data.objects.new('Curved floor chair',mesh);scene.collection.objects.link(o);parts.append(o)
finish('seat',[.84,.84],.87)
# Low shelf: two open shelves over sliding doors. No shelves intersect doors.
box((0,.265,.74),(1.6,.055,1.38),recess,.006,2)
for x in (-.74,.74):box((x,0,.74),(.12,.6,1.38),wood,.012,3)
for z in (.08,.55,1.02,1.43):box((0,0,z),(1.6 if z==1.43 else 1.36,.6,.10),wood,.012,3)
# closed lower compartment with discreet centre seam and recessed handles
for x,y in ((-.34,-.27),(.34,-.25)):
    box((x,y,.315),(.665,.055,.37),wood,.008,2)
    box((x+(.22 if x<0 else -.22),y-.036,.32),(.025,.018,.12),clay,.006,2)
finish('bookcase',[1.6,.6],1.48)
# Paper lantern: wood pedestal and continuous rounded shade.
box((0,0,.06),(.45,.45,.12),wood,.025,4)
cone((0,0,.83),.045,.045,1.54,wood)
sphere((0,0,1.96),(.59,.59,.72),fabric)
cone((0,0,1.61),.19,.19,.025,wood)
cone((0,0,2.32),.10,.10,.025,wood)
finish('lamp',[.65,.65],2.34)
# Small futon with a low continuous seam.
box((0,0,.075),(1,.8,.15),clay,.065,5)
finish('pillow',[1,.8],.15)
# Shoji: warm timber perimeter, translucent pane and sparse mullions.
for x in (-.66,.66):box((x,0,.6),(.08,.12,1.2),wood,.004,2)
for z in (.04,1.16):box((0,0,z),(1.24,.12,.08),wood,.004,2)
box((0,.028,.6),(1.25,.014,1.06),glass,0)
box((0,-.015,.6),(.035,.065,1.06),wood,.002,2)
for z in (.41,.79):box((0,-.015,z),(1.24,.065,.025),wood,.002,2)
box((0,0,.025),(1.5,.2,.05),wood,.006,2)
finish('window',[1.5,.2],1.2)
# Recessed matching frame uses the existing image aperture contract.
for x in (-.305,.305):box((x,0,.425),(.04,.12,.85),wood,.006,2)
for z in (.02,.83):box((0,0,z),(.57,.12,.04),wood,.006,2)
box((0,.025,.425),(.58,.015,.78),fabric,0)
finish('frame',[.65,.12],.85)
# Catalogue-only rugs reuse the approved geometry and change materials.
for shape,source_scene,source_name,size in [('rectangle','Botânica furniture','botanic-rug-root',[3,2.4]),('round','Biblioteca rugs','library-round-rug-root',[2.4,2.4]),('oval','Biblioteca rugs','library-oval-rug-root',[3,2.2]),('runner','Biblioteca rugs','library-runner-rug-root',[3.2,1.2])]:
    source=next(o for o in bpy.data.scenes[source_scene].objects if o.type=='EMPTY' and o.name.startswith(source_name))
    name='teahouse-rug' if shape=='rectangle' else 'teahouse-'+shape+'-rug'
    root=bpy.data.objects.new(name+'-root',None);scene.collection.objects.link(root);roots.append(root)
    for child in source.children:
        obj=child.copy();obj.data=child.data.copy();scene.collection.objects.link(obj);obj.parent=root;obj.hide_render=False
        for index,material in enumerate(obj.data.materials):
            role=material.name.split('.')[0]
            if role in ('botanic_sage','library_wine'):obj.data.materials[index]=fabric
            elif role in ('botanic_cream','library_parchment'):obj.data.materials[index]=wood
    parts.clear();feet.clear()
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
manifest['assets']=[a for a in manifest['assets'] if not a['modelId'].startswith('teahouse-')]+[a for a in assets if 'file' in a]
(OUT/'library-furniture-manifest.json').write_text(json.dumps(manifest,indent=2))
(OUT/'teahouse-manifest.json').write_text(json.dumps({'collection':'teahouse','assets':assets},indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'teahouse-collection.blend'));result={'assets':assets}
