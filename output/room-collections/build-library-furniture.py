"""Library furniture and matching botanical refinements, in the approved room scale."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections');H=math.sqrt(2/3)
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Biblioteca furniture')
if previous:
    for o in list(previous.objects):bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Biblioteca furniture');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard'
scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.worlds.new('Biblioteca furniture world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
def mat(name,color):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=True
    rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)];rgb=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    rgb=[v*.88 for v in rgb] if name=='botanic_sage' else rgb
    m.diffuse_color=(*rgb,1);shader=m.node_tree.nodes['Principled BSDF'];shader.inputs['Base Color'].default_value=(*rgb,1);shader.inputs['Roughness'].default_value=1;shader.inputs['Specular IOR Level'].default_value=0
    return m
wood=mat('library_wood','85603F');fabric=mat('library_fabric','A39A80');sage=fabric;cream=mat('library_brass','B69A62');glass=mat('library_glass','A8B9B2')
parts=[];feet=[]
def box(loc,dims,material,radius=.008,segments=1):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.dimensions=(dims[0],dims[1],dims[2]*H);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('Soft edge','BEVEL');b.width=radius;b.segments=segments;
    if radius: bpy.ops.object.modifier_apply(modifier=b.name)
    else: o.modifiers.remove(b)
    o.data.materials.append(material);parts.append(o);return o
def cone(loc,r1,r2,height,material):
    bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=r1,radius2=r2,depth=height*H,location=(loc[0],loc[1],loc[2]*H));o=bpy.context.object;o.data.materials.append(material);parts.append(o)
manifest=json.loads((OUT/'library-furniture-manifest.json').read_text());assets=[];roots=[];prefix='library'
requested={'library-seat'}
def finish(category,footprint,height):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();body=bpy.context.object;name=prefix+'-'+category;body.name=name
    scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    if category in ('bookcase', 'window'):
        sx,sy=(1.6/1.8,.6/.65) if category=='bookcase' else (1.4/1.56,.15/.23)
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

# Writing table: clipped corners with a narrow, continuous edge bevel.
x,y,cut=.9,.5,.085
loop=[(-x+cut,-y),(x-cut,-y),(x,-y+cut),(x,y-cut),(x-cut,y),(-x+cut,y),(-x,y-cut),(-x,-y+cut)]
vertices=[(px,py,z*H) for z in (1.08,1.2) for px,py in loop]
faces=[tuple(reversed(range(8))),tuple(range(8,16))]
faces += [(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
mesh=bpy.data.meshes.new('Continuous chamfered top');mesh.from_pydata(vertices,[],faces);mesh.update()
o=bpy.data.objects.new('Continuous chamfered top',mesh);scene.collection.objects.link(o)
bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
bevel=o.modifiers.new('Narrow continuous bevel','BEVEL');bevel.width=.012;bevel.segments=1;bpy.ops.object.modifier_apply(modifier=bevel.name)
o.data.materials.append(wood);parts.append(o)
box((0,.34,.98),(1.46,.065,.20),wood,.006)
# Continuous front apron with a broad arch cut into its lower edge.
edge=[(-.72,1.08),(.72,1.08),(.72,.85),(.56,.85),(.40,.91),(.20,.94),(0,.95),(-.20,.94),(-.40,.91),(-.56,.85),(-.72,.85)]
verts=[(x,y,z*H) for y in (-.39,-.32) for x,z in edge];n=len(edge)
faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
mesh=bpy.data.meshes.new('Arched apron');mesh.from_pydata(verts,[],faces);mesh.update();mesh.materials.append(wood)
o=bpy.data.objects.new('Arched apron',mesh);scene.collection.objects.link(o);parts.append(o)
for x in (-.37,.37):
    box((x,-.405,.985),(.56,.035,.16),wood,.004)
    box((x,-.435,.985),(.12,.026,.025),cream,.003)
for x in (-.7,.7):box((x,0,1.01),(.065,.68,.14),wood,.006)
# Doric-inspired legs: tapered shaft, restrained echinus and square abacus.
for x in (-.7,.7):
    for y in (-.34,.34):
        box((x,y,.035),(.16,.16,.07),wood,0)
        profile=[(.06,.061),(.10,.061),(.13,.052),(.88,.047),(.92,.052),(.96,.08),(1.0,.08)]
        count=16
        vertices=[(x+radius*math.cos(i*math.tau/count),y+radius*math.sin(i*math.tau/count),z*H) for z,radius in profile for i in range(count)]
        faces=[tuple(reversed(range(count))),tuple(range((len(profile)-1)*count,len(profile)*count))]
        for ring in range(len(profile)-1):
            for i in range(count):
                j=(i+1)%count
                faces.append((ring*count+i,ring*count+j,(ring+1)*count+j,(ring+1)*count+i))
        mesh=bpy.data.meshes.new('Doric leg');mesh.from_pydata(vertices,[],faces);mesh.materials.append(wood);mesh.update()
        for face in list(mesh.polygons)[2:]:face.use_smooth=True
        o=bpy.data.objects.new('Doric leg',mesh);scene.collection.objects.link(o);parts.append(o)
        box((x,y,1.035),(.19,.19,.09),wood,0)
finish('desk',[1.8,1],1.2)
# Compact reading armchair: continuous padded arms and short exposed feet.
box((0,0,.49),(.88,.87,.2),fabric,.04,2)
box((0,-.10,.65),(.56,.59,.16),fabric,.045,2)
box((0,.33,1.045),(.88,.22,.81),fabric,.065,3)
for x in (-.375,.375):
    box((x,-.015,.77),(.17,.85,.64),fabric,.065,3)
# Merge the upholstered shell before creating its outline: no hidden arm/back faces.
shell=parts[0]
for component in [parts[3],parts[4],parts[2]]:
    bpy.ops.object.select_all(action='DESELECT');shell.select_set(True);bpy.context.view_layer.objects.active=shell
    union=shell.modifiers.new('Continuous upholstery','BOOLEAN');union.operation='UNION';union.solver='EXACT';union.object=component
    bpy.ops.object.modifier_apply(modifier=union.name)
    parts.remove(component);bpy.data.objects.remove(component,do_unlink=True)
for x in (-.31,.31):
    for y in (-.30,.30):
        box((x,y,.195),(.12,.12,.39),wood,.006)
        feet.append((x,y))
finish('seat',[.92,.92],1.45)
# Continuous classical side panels; capitals stay under the cornice.
box((0,.245,1.28),(1.5,.045,2.32),wood,.004)
for x in (-.75,.75):
    profile=[(.13,.20,-.29),(.22,.20,-.29),(.29,.15,-.275),(2.25,.15,-.275),(2.32,.20,-.29),(2.44,.20,-.29)]
    vertices=[]
    for z,width,front in profile:
        vertices += [(x-width/2,front,z*H),(x+width/2,front,z*H),(x+width/2,.275,z*H),(x-width/2,.275,z*H)]
    faces=[(3,2,1,0),tuple(range((len(profile)-1)*4,len(profile)*4))]
    for ring in range(len(profile)-1):
        for i in range(4):
            j=(i+1)%4
            faces.append((ring*4+i,ring*4+j,(ring+1)*4+j,(ring+1)*4+i))
    mesh=bpy.data.meshes.new('Continuous library pilaster');mesh.from_pydata(vertices,[],faces);mesh.materials.append(wood);mesh.update()
    o=bpy.data.objects.new('Continuous library pilaster',mesh);scene.collection.objects.link(o);parts.append(o)
# Recessed shelf edges stop inside the opening instead of crossing the columns.
for z in (.71,1.34,1.97):box((0,.01,z),(1.35,.45,.1),wood,.007)
box((0,0,2.52),(1.76,.61,.16),wood,.012)
box((0,0,.065),(1.76,.61,.13),wood,.012)
finish('bookcase',[1.8,.65],2.6)
# Library lamp: stepped brass foot and a parchment bell shade.
cone((0,0,.035),.27,.27,.07,cream)
cone((0,0,.1),.21,.14,.08,cream)
cone((0,0,1.08),.035,.035,1.94,cream)
cone((0,0,2.15),.35,.29,.12,fabric)
cone((0,0,2.39),.29,.16,.36,fabric)
finish('lamp',[.65,.65],2.57)
box((0,0,.025),(1,.8,.05),wood,.02,3)
box((0,0,.075),(.97,.77,.09),fabric,.035,3)
finish('pillow',[1,.8],.12)
# Window uses a single ring rather than four intersecting corner blocks.
outer=[(-.74,0),(.74,0),(.74,1.2),(-.74,1.2)]
inner=[(-.65,.095),(.65,.095),(.65,1.095),(-.65,1.095)]
verts=[(x,y,z*H) for y in (-.07,.07) for loop in (outer,inner) for x,z in loop]
faces=[]
for i in range(4):
    j=(i+1)%4
    faces.extend([(i,j,j+4,i+4),(i+8,i+12,j+12,j+8),(i,i+8,j+8,j),(i+4,j+4,j+12,i+12)])
mesh=bpy.data.meshes.new('Library window ring');mesh.from_pydata(verts,[],faces);mesh.materials.append(wood);mesh.update()
o=bpy.data.objects.new('Library window ring',mesh);scene.collection.objects.link(o);parts.append(o)
box((0,.04,.595),(1.3,.025,1),glass,0)
box((0,-.075,.595),(.045,.09,1),wood,.003)
box((0,-.075,.69),(1.3,.09,.045),wood,.003)
box((0,-.045,.015),(1.56,.23,.07),wood,.009)
finish('window',[1.56,.23],1.2)
# Botanical writing table: five broad boards and two garden trestles.
prefix='botanic'
botanic_wood=mat('botanic_wood_desk','D8AE78')
for y in (-.392,-.196,0,.196,.392):
    box((0,y,1.15),(1.8,.184,.10),botanic_wood,.015,2)
for x in (-.67,.67):
    box((x,0,1.03),(.14,.82,.14),botanic_wood,.008)
    for y in (-.32,.32):
        leg=box((x,y,.505),(.12,.12,1.01),botanic_wood,.008)
        leg.rotation_euler.x=y*.18
        feet.append((x,y+math.sin(y*.18)*.505*H))
    box((x,0,.28),(.10,.75,.08),botanic_wood,.006)
box((0,0,.28),(1.34,.08,.08),botanic_wood,.006)
finish('desk',[1.8,1],1.2)
# Frameless greenhouse pane, frosted glazing and discreet retaining clips.
glazing=mat('botanic_glass','BCD5CF');reflection=mat('botanic_glass_reflection','E1EDE3');clip=mat('window_frame','D8AE78')
box((0,.015,.6),(1.56,.06,1.2),glazing,.018,3)
# A small matte reflection stays within the pane, without alpha or texture.
verts=[(-.57,-.02,.83*H),(-.46,-.02,.83*H),(-.16,-.02,1.10*H),(-.27,-.02,1.10*H)]
mesh=bpy.data.meshes.new('Glass reflection');mesh.from_pydata(verts,[],[(0,1,2,3)]);mesh.materials.append(reflection);mesh.update()
o=bpy.data.objects.new('Glass reflection',mesh);scene.collection.objects.link(o);parts.append(o)
for x in (-.735,.735):
    for z in (.20,1.0):box((x,-.04,z),(.055,.045,.065),clip,.004)
finish('window',[1.56,.23],1.2)
# Botanical garden chair: curved open back, broad wooden slats, sage cushion.
prefix='botanic'
botanic_wood=mat('botanic_wood_seat','D8AE78');botanic_sage=mat('botanic_sage_seat','8FAD82')
box((0,0,.63),(.75,.8,.1),botanic_wood,.025,2)
box((0,-.03,.705),(.67,.66,.09),botanic_sage,.03,2)
for x in (-.27,.27):
    for y in (-.27,.27):
        box((x,y,.29),(.12,.12,.58),botanic_wood,.006)
        feet.append((x,y))
    box((x,.27,.96),(.08,.09,.66),botanic_wood,.012,2)
for x in (-.23,0,.23):
    slat=box((x,.30-abs(x)*.25,1.305),(.22,.09,.49),botanic_wood,.03,3)
    slat.rotation_euler.z=-x*.5
finish('seat',[.75,.8],1.55)
# Botanical lamp identity comes from a leaf-like shade and light wood, not green.
prefix='botanic'
wood=mat('botanic_wood_refined','D8AE78');fabric=mat('botanic_fabric_linen','EBDDC1')
cone((0,0,.04),.27,.27,.08,wood)
cone((0,0,1.06),.035,.035,2,wood)
cone((0,0,2.12),.34,.3,.14,fabric)
cone((0,0,2.36),.3,.13,.34,fabric)
finish('lamp',[.65,.65],2.53)
bpy.ops.object.camera_add();camera=bpy.context.object;camera.data.type='ORTHO';scene.camera=camera
for loc,energy in [((-3,-4,7),900),((4,-2,5),450)]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=energy;o.data.size=5;o.rotation_euler=(Vector((0,0,1))-o.location).to_track_quat('-Z','Y').to_euler()
for asset in assets:
    root=next(root for root in roots if root.name.startswith(asset['modelId']+'-root'))
    for other in roots:
        for o in other.children:o.hide_render=other!=root
    h=asset['height_tiles']*H
    camera.location=(5,-7,h/2+math.sqrt(74)/math.sqrt(3));camera.rotation_euler=(Vector((0,0,h/2))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=max(1.3,asset['footprint'][0]*1.5,h*1.3)
    scene.render.filepath=str(OUT/asset['preview']);bpy.ops.render.render(write_still=True)
for root in roots:
    for o in root.children:o.hide_render=False
manifest['assets']=[a for a in manifest['assets'] if a['modelId'] not in requested]+assets
(OUT/'library-furniture-manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'library-furniture.blend'))
result={'assets':assets}
