"""Plant catalogue in the approved room scale."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections');H=math.sqrt(2/3)
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Plant catalogue')
if previous:
    for o in list(previous.objects):bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Plant catalogue');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard'
scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Plant catalogue world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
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
manifest=json.loads((OUT/'library-furniture-manifest.json').read_text());assets=[];roots=[];prefix='succulent'
requested={name+'-plant' for name in ('succulent','cactus','zz','monstera','snake','ficus')}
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



green=mat('plant_leaf','648752');light=mat('plant_leaf_light','8FAA72');soil=mat('plant_soil','59432F');pot=mat('plant_pot','D1B893');terracotta=mat('plant_clay','BD805F')
def leaf(start,end,width,material):
    a=Vector(start);b=Vector(end);a.z*=H;b.z*=H;direction=b-a
    side=direction.cross(Vector((0,0,1)))
    if side.length<.001:side=Vector((1,0,0))
    side.normalize();mid=a+direction*.5;ridge=mid+Vector((0,0,.035))
    verts=[a]
    for i in range(1,8):
        t=i/8;w=math.sin(math.pi*t)*width/2
        if width>.3 and i in (2,4,6):w*=.48
        verts.append(a+direction*t+side*w)
    verts.append(b)
    for i in range(7,0,-1):
        t=i/8;w=math.sin(math.pi*t)*width/2
        if width>.3 and i in (2,4,6):w*=.48
        verts.append(a+direction*t-side*w)
    verts.append(ridge);faces=[(i,(i+1)%16,16) for i in range(16)]
    mesh=bpy.data.meshes.new('Leaf');mesh.from_pydata(verts,[],faces);mesh.materials.append(material);mesh.update();obj=bpy.data.objects.new('Leaf',mesh);scene.collection.objects.link(obj)
    solid=obj.modifiers.new('Leaf thickness','SOLIDIFY');solid.thickness=.014;bpy.context.view_layer.objects.active=obj;obj.select_set(True);bpy.ops.object.modifier_apply(modifier=solid.name);parts.append(obj)
def stem(a,b,r=.018):
    a=Vector((a[0],a[1],a[2]*H));b=Vector((b[0],b[1],b[2]*H));delta=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=r,radius2=r*.65,depth=delta.length,location=(a+b)/2);obj=bpy.context.object;obj.rotation_euler=delta.to_track_quat('Z','Y').to_euler();obj.data.materials.append(green);parts.append(obj)
for name,width,height in [('succulent',.5,.65),('cactus',.48,.95),('zz',.7,1.15),('monstera',1.05,1.5),('snake',.65,1.35),('ficus',.95,2.0)]:
    prefix=name;radius=.16 if name in ('succulent','cactus') else .23;base=.27 if radius==.16 else .38
    cone((0,0,base/2),radius*.78,radius,base,terracotta if name in ('cactus','monstera') else pot)
    cone((0,0,base+.003),radius*.94,radius*.94,.012,soil)
    if name=='succulent':
        for ring in range(2):
            for i in range(7):
                a=i*math.tau/7+ring*.4;r=.24-ring*.06
                leaf((0,0,base),(r*math.cos(a),r*math.sin(a),.46+ring*.17),.17,light if i%2 else green)
    elif name=='cactus':
        cone((0,0,.6),.095,.07,.65,green)
        for x,z in [(-.15,.58),(.15,.69)]:
            stem((0,0,z),(x,0,z),.055);cone((x,0,z+.09),.055,.045,.2,light)
    elif name=='snake':
        for i in range(7):
            a=i*2.4;r=.12;z=height-i*.065
            leaf((r*math.cos(a),r*math.sin(a),base),(.22*math.cos(a),.22*math.sin(a),z),.12,green if i%2 else light)
    elif name=='zz':
        for i in range(5):
            a=i*math.tau/5;end=(.18*math.cos(a),.18*math.sin(a),height-i*.065);stem((0,0,base),end)
            for j in range(3):
                z=base+.2+j*.19
                for sign in (-1,1):leaf((end[0]*.6,end[1]*.6,z),(end[0]+sign*.16*math.sin(a),end[1]+sign*.16*math.cos(a),z+.13),.11,light if j%2 else green)
    elif name=='monstera':
        for i in range(6):
            a=i*math.tau/6;z=.8+i*.12;r=.4
            joint=(.12*math.cos(a),.12*math.sin(a),z);stem((0,0,base),joint)
            leaf(joint,(r*math.cos(a),r*math.sin(a),z+.13),.34,light if i%2 else green)
    else:
        stem((0,0,base),(0,0,1.75),.035)
        for i in range(12):
            a=i*2.4;z=.9+i*.085;r=.36
            stem((0,0,z),(.15*math.cos(a),.15*math.sin(a),z+.08),.012)
            leaf((.1*math.cos(a),.1*math.sin(a),z), (r*math.cos(a),r*math.sin(a),min(height,z+.2)),.2,light if i%3 else green)
    finish('plant',[width,width],height)
bpy.ops.object.camera_add();camera=bpy.context.object;camera.data.type='ORTHO';scene.camera=camera
for loc,energy in [((-3,-4,7),900),((4,-2,5),450)]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=energy;o.data.size=5;o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
for asset,root in zip(assets,roots):
    for other in roots:
        for obj in other.children:obj.hide_render=other!=root
    h=asset['height_tiles']*H;camera.location=(5,-7,h/2+math.sqrt(74)/math.sqrt(3));camera.rotation_euler=(Vector((0,0,h/2))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=max(1.3,h*1.4)
    scene.render.filepath=str(OUT/asset['preview']);bpy.ops.render.render(write_still=True)
for root in roots:
    for obj in root.children:obj.hide_render=False
manifest['assets']=[a for a in manifest['assets'] if a['modelId'] not in requested]+assets
(OUT/'library-furniture-manifest.json').write_text(json.dumps(manifest,indent=2))
(OUT/'plants-manifest.json').write_text(json.dumps({'assets':assets},indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'plants.blend'));result={'assets':assets}
