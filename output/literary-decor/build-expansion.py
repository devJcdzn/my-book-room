"""Nine literary decorations. Run through the interactive Blender MCP; preserves existing scenes."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
BASE=Path('/Users/lopesjean/Projects/my-book-room/output/literary-decor')
H=math.sqrt(2/3)
OUT=BASE
GENRE='fantasy'
WALL=False
scene=None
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
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    scene.cursor.location=(0,0,0); bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    body.data.update()
    verts=[]
    for v in body.data.vertices:
        co=v.co+v.normal*.002; co.z=co.z if WALL else max(.0005,co.z); verts.append(co)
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
    assets.append({'id':model_id,'label':label,'file':path.name,'dimensions_blender':dimensions,'footprint_tiles':dimensions[:2],'height_tiles':dimensions[2]/H,'pivot':[0,0,0],'triangles':sum(len(o.data.loop_triangles) for o in (body,outline)),'materials':[m.name for m in body.data.materials]+[dark.name],'bytes':path.stat().st_size,'creditCost':1,'genres':[GENRE],'surfaces':['desk','shelf']})
    roots.append(root); parts.clear()
    return root

# Curved profiles, rings, rods and spheres share the approved matte treatment.
def lathe(name, profile, material, segments=40):
    verts=[]
    for radius,z in profile:
        for i in range(segments):
            a=math.tau*i/segments;verts.append((radius*math.cos(a),radius*math.sin(a),z))
    faces=[]
    for j in range(len(profile)-1):
        for i in range(segments):
            n=(i+1)%segments;faces.append((j*segments+i,j*segments+n,(j+1)*segments+n,(j+1)*segments+i))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);scene.collection.objects.link(o)
    for p in mesh.polygons:p.use_smooth=True
    return finish_part(o,material)

def sphere(name, loc, scale, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=loc)
    o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    for p in o.data.polygons:p.use_smooth=True
    return finish_part(o,material)

def rod(name,a,b,r1,r2,material):
    a,b=Vector(a),Vector(b);o=cone(name,(a+b)/2,r1,r2,(b-a).length,material,16)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return o

def ring(name,loc,radius,thickness,material,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=40,minor_segments=8,location=loc,major_radius=radius,minor_radius=thickness,rotation=rotation)
    o=bpy.context.object;o.name=name
    for p in o.data.polygons:p.use_smooth=True
    return finish_part(o,material)

def begin(slug,name,genre):
    global scene,OUT,GENRE,parts,assets,roots
    OUT=BASE/slug;OUT.mkdir(exist_ok=True);GENRE=genre
    scene=bpy.data.scenes.new(name);bpy.context.window.scene=scene
    scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=scene.render.resolution_y=640;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='Standard'
    scene.world=bpy.data.worlds.new(name+' world');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.78,.73,.63,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.7
    parts=[];assets=[];roots=[]

def complete(model_id,label,surface='desk',wall=False):
    global WALL
    WALL=wall
    # All geometry remains in object-local coordinates; only the origin changes.
    if wall:
        for o in parts:
            o.location.z-=.425*H
            o.location.y-=.023
    root=finish(model_id,label)
    assets[-1]['surfaces']=['desk','shelf'] if surface=='desk' else [surface]
    assets[-1]['pivot_type']='rear-center; wall lies in local XZ plane, front faces -Y' if wall else 'base-center'
    return root

terra=mat('mare_terracotta','B8754C');sand=mat('mare_sand','E2C89C');stone=mat('mare_stone','B7B2A0');sea=mat('mare_blue','648C94')
wood=mat('archive_wood','735741');paper=mat('archive_paper','E9DCC1');red=mat('archive_marker','9E5E4A');lens=mat('archive_lens','B3C5C2')
plum=mat('horror_cover','605167');orange=mat('horror_ceramic','C88D51');bark=mat('horror_bark','766452');pot=mat('horror_pot','727B68');soil=mat('horror_soil','4B4236')
collections=[]

begin('mare-mitologica','Maré mitológica — decorações','fantasy')
# Amphora: curved belly, two handles, hollow lip, restrained geometric band.
lathe('Amphora',[(0,0),(.063,0),(.07,.018),(.067,.038),(.093,.07),(.115,.13),(.11,.19),(.079,.24),(.048,.27),(.047,.31),(.065,.32),(.066,.334),(.048,.334),(.038,.318),(.038,.28)],terra)
for side in (-1,1):
    tube('Handle',[(side*.046,0,.292),(side*.096,0,.294),(side*.139,0,.262),(side*.143,0,.21),(side*.117,0,.171),(side*.109,0,.155)],.013,terra)
lathe('Cream band',[(.114,.117),(.117,.127),(.117,.149),(.114,.159)],sand)
for i in range(10):
    a=i*math.tau/10
    points=[]
    for da,z in [(-.17,.14),(-.07,.14),(-.07,.151),(.07,.151),(.07,.129),(.17,.129)]:
        points.append((.118*math.cos(a+da),.118*math.sin(a+da),z))
    tube('Band geometry',points,.0025,terra)
complete('mare-amphora','Ânfora com faixa geométrica')
# Shell: tapered logarithmic spiral with a broad flared mouth, on a low plinth.
box('Shell support',(0,0,.015),(.31,.20,.03),stone,.01)
verts=[];faces=[];steps=84;sides=12
for i in range(steps):
    t=i/(steps-1);a=math.tau*1.65*t;radius=.009+.087*t
    center=Vector((radius*math.cos(a)-.015,0,.142+radius*math.sin(a)))
    radial=Vector((math.cos(a),0,math.sin(a)));width=.003+.047*t*t
    for j in range(sides):
        b=math.tau*j/sides;verts.append(center+radial*(math.cos(b)*width)+Vector((0,math.sin(b)*width*.78,0)))
for i in range(steps-1):
    for j in range(sides):faces.append((i*sides+j,i*sides+(j+1)%sides,(i+1)*sides+(j+1)%sides,(i+1)*sides+j))
faces.append(tuple(reversed(range(sides))))
mesh=bpy.data.meshes.new('Spiral shell');mesh.from_pydata(verts,[],faces);mesh.update();o=bpy.data.objects.new('Spiral shell',mesh);scene.collection.objects.link(o)
for p in mesh.polygons:p.use_smooth=True
finish_part(o,sand)
# Discreet support touches shell and plinth.
cone('Shell rest',(0,0,.054),.045,.025,.08,stone,24)
complete('mare-spiral-shell','Concha espiral sobre apoio')
# Low fluted pedestal. Sixteen soft ribs imply carved stone.
box('Pedestal plinth',(0,0,.035),(.50,.50,.07),stone,.012)
cone('Base ring',(0,0,.102),.205,.188,.065,stone)
cone('Column core',(0,0,.365),.155,.155,.47,stone,40)
for i in range(16):
    a=i*math.tau/16
    rod('Fluting',(math.cos(a)*.143,math.sin(a)*.143,.14),(math.cos(a)*.143,math.sin(a)*.143,.59),.019,.019,stone)
cone('Capital',(0,0,.625),.178,.211,.07,stone)
box('Pedestal top',(0,0,.69),(.52,.52,.06),stone,.01)
complete('mare-stone-pedestal','Pedestal de pedra canelado','floor')
collections.append((scene,OUT,assets[:],roots[:]))

begin('arquivo-de-misterios','Arquivo de mistérios — decorações','mystery')
# Two envelopes, seal and diagonal magnifying glass.
box('Bottom envelope',(0,0,.009),(.36,.25,.018),paper,.003)
box('Top envelope',(.014,.005,.027),(.32,.23,.018),pages,.003)
tube('Envelope flap',[(-.142,.108,.038),(.014,.01,.038),(.169,.108,.038)],.0018,wood)
cone('Wax seal',(.014,.01,.041),.014,.014,.006,red,24)
ring('Magnifier rim',(-.058,.015,.060),.073,.009,brass)
cone('Opaque lens',(-.058,.015,.059),.064,.064,.008,lens,40)
rod('Handle neck',(-.01,-.033,.059),(.035,-.077,.059),.006,.006,brass)
rod('Wood handle',(.032,-.074,.059),(.126,-.167,.059),.012,.014,wood)
complete('archive-magnifier','Lupa sobre envelopes')
# Open pocket watch supported at an angle. Group tilted around X.
watch_start=len(parts)
cone('Watch back',(0,0,.012),.085,.085,.024,brass)
cone('Watch face',(0,0,.026),.073,.073,.006,paper)
ring('Watch rim',(0,0,.031),.079,.006,brass)
for i in range(12):
    a=i*math.tau/12
    tube('Hour marker',[(math.sin(a)*.059,math.cos(a)*.059,.033),(math.sin(a)*.066,math.cos(a)*.066,.033)],.0018,wood)
tube('Hour hand',[(0,0,.036),(-.028,.02,.036)],.0025,wood)
tube('Minute hand',[(0,0,.037),(.014,.052,.037)],.0018,wood)
cone('Hand pin',(0,0,.039),.005,.005,.004,brass,16)
ring('Watch crown',(0,.097,.012),.014,.004,brass)
# Lid opened sideways: subtle matching circular form.
cone('Watch lid',(-.142,.003,.015),.076,.076,.012,brass)
cone('Lid inset',(-.142,.003,.022),.066,.066,.003,sand)
# Tilt all watch components together to face front; support below.
from mathutils import Matrix
rotation=Matrix.Rotation(math.radians(64),4,'X')
for o in parts[watch_start:]:
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    o.matrix_world=Matrix.Translation((.05,0,.13))@rotation@o.matrix_world
box('Watch stand',(0,0,.018),(.30,.16,.036),wood,.009)
rod('Stand back',(.055,.035,.035),(.055,.035,.16),.015,.012,wood)
complete('archive-pocket-watch','Relógio de bolso em suporte')
# Wall frame, abstract street map with only three markers. Front is -Y.
box('Frame backing',(0,0,.425*H),(.65,.046,.85*H),wood,.008)
box('Map paper',(0,-.028,.425*H),(.575,.014,.775*H),paper,.003)
for x in (-.31,.31):box('Frame side',(x,-.038,.425*H),(.03,.025,.85*H),wood,.004)
for z in (.016,.834):box('Frame edge',(0,-.038,z*H),(.65,.025,.032*H),wood,.004)
paths=[ [(-.25,.13),(-.12,.27),(-.15,.48),(.02,.69)], [(-.26,.61),(-.05,.55),(.10,.59),(.25,.49)], [(-.20,.32),(.01,.35),(.12,.25),(.24,.28)], [(.08,.08),(.06,.39),(.22,.72)] ]
for path in paths:tube('Abstract street',[(x,-.040,z*H) for x,z in path],.006,stone)
for x,z in [(-.12,.27),(.10,.59),(.12,.25)]:sphere('Map marker',(x,-.05,z*H),(.018,.006,.018),red)
complete('archive-city-map','Quadro com mapa abstrato','wall',wall=True)
collections.append((scene,OUT,assets[:],roots[:]))

begin('terror-de-papel','Terror de papel — decorações','horror')
box('Book bottom',(0,0,.012),(.30,.40,.024),plum)
box('Book pages',(.006,0,.044),(.272,.375,.042),pages,.003)
box('Book top',(0,0,.078),(.30,.40,.026),plum)
box('Book spine',(-.141,0,.045),(.018,.40,.07),plum,.003)
# Web in the cover corner: five radial strands with two connected arcs.
center=Vector((-.128,.175,.093));ends=[]
for angle in (0,math.pi/8,math.pi/4,3*math.pi/8,math.pi/2):
    end=center+Vector((math.cos(angle)*.19,-math.sin(angle)*.19,0));ends.append(end)
    tube('Web radial',[center,end],.0025,feather)
for t in (.35,.65,.92):tube('Web arc',[center+(end-center)*t for end in ends],.0025,feather)
complete('horror-web-book','Livro com teia em relevo')
# Ribbed ceramic pumpkin with original simple face, no cutout complexity.
verts=[];faces=[];rings=17;segments=64
for j in range(rings):
    theta=.02+(math.pi-.04)*j/(rings-1)
    for i in range(segments):
        a=math.tau*i/segments
        r=.105*math.sin(theta)*(1+.065*math.cos(8*a))
        verts.append((r*math.cos(a),r*math.sin(a),.09+.09*math.cos(theta)))
for j in range(rings-1):
    for i in range(segments):
        n=(i+1)%segments;faces.append((j*segments+i,(j+1)*segments+i,(j+1)*segments+n,j*segments+n))
mesh=bpy.data.meshes.new('Ceramic pumpkin');mesh.from_pydata(verts,[],faces);mesh.update()
o=bpy.data.objects.new('Ceramic pumpkin',mesh);scene.collection.objects.link(o)
for p in mesh.polygons:p.use_smooth=True
finish_part(o,orange)
cone('Pumpkin base',(0,0,.007),.072,.08,.014,orange,32)
rod('Pumpkin stem',(0,0,.17),(.015,.004,.205),.012,.008,bark)
# Face pieces hug the ceramic surface and remain visible at small scale.
for x in (-.035,.035):
    mesh=bpy.data.meshes.new('Eye');mesh.from_pydata([(x-.012,-.098,.113),(x+.012,-.098,.113),(x,-.089,.136)],[],[(0,1,2)]);mesh.update()
    o=bpy.data.objects.new('Pumpkin eye',mesh);scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    mod=o.modifiers.new('Face thickness','SOLIDIFY');mod.thickness=.003;bpy.ops.object.modifier_apply(modifier=mod.name);finish_part(o,dark)
tube('Pumpkin smile',[(-.048,-.099,.075),(-.026,-.105,.061),(0,-.107,.056),(.026,-.105,.061),(.048,-.099,.075)],.005,dark)
complete('horror-ceramic-pumpkin','Abóbora cerâmica')
# Compact dry tree: continuous tapered branches seated in a solid floor planter.
lathe('Tree planter',[(0,0),(.125,0),(.132,.02),(.165,.23),(.17,.25),(.15,.26),(.145,.235)],pot)
cone('Soil',(0,0,.235),.143,.143,.014,soil)
branches=[((0,0,.24),(.01,0,.51),.038,.029),((.01,0,.51),(-.045,.015,.74),.029,.019),((-.045,.015,.74),(.005,.01,.96),.019,.009),((.005,.01,.96),(-.035,.02,1.08),.009,.003),((.0,0,.47),(-.17,-.01,.64),.023,.014),((-.17,-.01,.64),(-.23,.0,.81),.014,.003),((-.17,-.01,.64),(-.28,-.04,.7),.012,.003),((-.015,.0,.62),(.18,.015,.76),.022,.012),((.18,.015,.76),(.25,.01,.93),.012,.003),((.18,.015,.76),(.29,.02,.80),.009,.003),((-.04,.015,.75),(-.14,.13,.89),.014,.004)]
# Height contract: 1.2 tiles including vessel.
for a,b,r1,r2 in branches:rod('Dry branch',(a[0],a[1],a[2]*.89),(b[0],b[1],b[2]*.89),r1,r2,bark)
complete('horror-dry-tree','Árvore seca em vaso','floor')
collections.append((scene,OUT,assets[:],roots[:]))

# Studio cameras and supporting approved furniture; no furniture enters item GLBs.
def setup_camera(target,scale,angle=45):
    a=math.radians(angle);target=Vector(target);camera=scene.camera
    camera.location=target+Vector((math.cos(a)*4,-math.sin(a)*4,4*math.tan(math.radians(30))))
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale

def render(name,target,scale,angle=45):
    setup_camera(target,scale,angle);scene.render.filepath=str(OUT/name);bpy.ops.render.render(write_still=True)

def show(root,value):
    for child in root.children:child.hide_render=not value

for scene,OUT,assets,roots in collections:
    bpy.context.window.scene=scene
    bpy.ops.object.camera_add();scene.camera=bpy.context.object;scene.camera.data.type='ORTHO'
    bpy.ops.object.light_add(type='AREA',location=(-3,-4,6));light=bpy.context.object;light.data.energy=450;light.data.shape='DISK';light.data.size=4
    light.rotation_euler=(Vector((0,0,.7))-light.location).to_track_quat('-Z','Y').to_euler()
    for root,asset in zip(roots,assets):
        for other in roots:show(other,other==root)
        height=asset['dimensions_blender'][2]
        center=(0,0,0 if asset['surfaces']==['wall'] else height/2)
        scale=max(asset['dimensions_blender'])*1.8
        for index,angle in enumerate((45,135,225,315)):
            render(asset['id']+'-view-'+str(index+1)+'.png',center,scale,angle)
        asset['previews']=[asset['id']+'-view-'+str(i)+'.png' for i in range(1,5)]
    for root in roots:show(root,True)
    before=set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(BASE.parent/'room-3d-prototype/glb-approved/mesa.glb'))
    desk=list(set(scene.objects)-before);bpy.context.view_layer.update()
    points=[o.matrix_world@Vector(c) for o in desk if o.type=='MESH' for c in o.bound_box]
    top=max(p.z for p in points)
    roots[0].location=(-.42,-.08,top);roots[1].location=(.1,-.06,top)
    if assets[2]['surfaces']==['wall']:
        roots[2].location=(.2,.543,1.26)
        box('Preview wall',(0,.58,1.0),(2.1,.07,2.0),stone,.003)
    else:roots[2].location=(1.18,.16,0)
    render('collection-preview.png',(.25,0,.72),3.35)
    manifest={'collection':scene.name.split(' —')[0],'status':'art expansion; integration and mobile performance unverified','reference':'estudo-encantado approved pilot','vertical_unit':H,'outline_width':.002,'camera':{'projection':'orthographic','elevation_degrees':30,'azimuth_degrees':45},'credit_policy':'1 compatible genre or Universal credit per object; metadata only','assets':assets}
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))

# Reimport each exported item into a dedicated validation scene.
validation=bpy.data.scenes.new('Literary expansion — GLB checks');bpy.context.window.scene=validation
checks=[]
for source,out,entries,rs in collections:
    for asset in entries:
        before=set(validation.objects);bpy.ops.import_scene.gltf(filepath=str(out/asset['file']));new=list(set(validation.objects)-before);bpy.context.view_layer.update()
        points=[o.matrix_world@Vector(c) for o in new if o.type=='MESH' for c in o.bound_box]
        dims=[max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)]
        check={'id':asset['id'],'dimensions':dims,'max_dimension_error':max(abs(a-b) for a,b in zip(dims,asset['dimensions_blender'])),'base_z':min(p.z for p in points),'cameras':sum(o.type=='CAMERA' for o in new),'lights':sum(o.type=='LIGHT' for o in new)}
        checks.append(check)
        for o in new:o.hide_render=True
    manifest=json.loads((out/'manifest.json').read_text());manifest['glb_roundtrip']=[c for c in checks if any(c['id']==a['id'] for a in entries)];(out/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))

# Common scale comparison: nine new items next to the unchanged approved pilot GLBs.
scene=bpy.data.scenes.new('Literary expansion — overview');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=1200;scene.render.resolution_y=850;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='Standard';scene.world=collections[0][0].world
for row,(source,out,entries,rs) in enumerate(collections):
    for col,asset in enumerate(entries):
        before=set(scene.objects);bpy.ops.import_scene.gltf(filepath=str(out/asset['file']));new=list(set(scene.objects)-before)
        for o in new:
            if o.parent is None:o.location=(col*1.35-1.35,row*2.1, .425*H if asset['surfaces']==['wall'] else 0)
for col,name in enumerate(('study-clasp-book','study-ink-quill','study-reading-candle')):
    before=set(scene.objects);bpy.ops.import_scene.gltf(filepath=str(BASE/'estudo-encantado'/(name+'.glb')));new=list(set(scene.objects)-before)
    for o in new:
        if o.parent is None:o.location=(col*1.35-1.35,6.3,0)
bpy.ops.object.camera_add();scene.camera=bpy.context.object;scene.camera.data.type='ORTHO'
bpy.ops.object.light_add(type='AREA',location=(-3,-4,6));bpy.context.object.data.energy=600;bpy.context.object.data.size=5
OUT=BASE;render('expansion-overview.png',(0,3.0,.35),7.2,90)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':area.spaces.active.region_3d.view_perspective='CAMERA'
bpy.ops.wm.save_as_mainfile(filepath=str(BASE/'literary-expansion.blend'))
result={'file':str(BASE/'literary-expansion.blend'),'objects':len(checks),'roundtrip':checks}
