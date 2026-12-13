"""Run through Blender MCP. New scene; original collection files remain untouched."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
BASE = Path('/Users/lopesjean/Projects/my-book-room/output/literary-decor')
helpers = (BASE/'build-expansion.py').read_text().split('collections=[]')[0]
exec(compile(helpers.replace('v.normal*.002', 'v.normal*.008'), 'cozy-model-helpers', 'exec'))
with bpy.data.libraries.load(str(BASE.parent/'room-3d-prototype/cozy-room-outlined.blend'),link=False) as (src,dst):
    dst.materials=['cozy_outline']
dark=dst.materials[0]
begin('christmas-2026','Natal no seu cantinho','fantasy')
green=mat('christmas_sage','596F50'); red=mat('christmas_burgundy','A14F45')
cream=mat('christmas_cream','EADDC1'); gold=mat('christmas_gold','B89B59'); wood=mat('christmas_wood','92704E')

def star(loc,radius,depth,material):
    pts=[]
    for i in range(10):
        a=math.pi/2+i*math.pi/5;r=radius if i%2==0 else radius*.45
        pts.append((loc[0]+r*math.cos(a),loc[2]+r*math.sin(a)))
    vertices=[(x,loc[1]+y,z) for y in (-depth/2,depth/2) for x,z in pts]
    faces=[tuple(reversed(range(10))),tuple(range(10,20))]+[(i,(i+1)%10,(i+1)%10+10,i+10) for i in range(10)]
    mesh=bpy.data.meshes.new('Star');mesh.from_pydata(vertices,[],faces);mesh.update()
    obj=bpy.data.objects.new('Star',mesh);scene.collection.objects.link(obj);finish_part(obj,material,.002)

def fir(scale=1,offset=(0,0,0)):
    x,y,z=offset
    cone('Trunk',(x,y,z+.035*scale),.024*scale,.024*scale,.07*scale,wood)
    for radius,center,height in [(.14,.15,.20),(.115,.25,.19),(.083,.34,.18)]:
        cone('Soft fir tier',(x,y,z+center*scale),radius*scale,.008*scale,height*scale,green)

cone('Tree pot',(0,0,.035),.075,.085,.07,wood)
fir(1,(0,0,.04))
star((0,0,.50),.045,.015,gold)
for x,y,z,material in [(-.07,-.08,.19,cream),(.065,-.07,.28,red),(-.035,-.05,.37,gold),(.085,.03,.19,gold),(-.08,.02,.28,red)]:
    sphere('Small ornament',(x,y,z),(.014,)*3,material)
complete('christmas-reading-tree','Pinheiro de leitura')
box('Gift box',(0,0,.095),(.27,.24,.19),red,.014)
box('Gift lid',(0,0,.19),(.285,.255,.035),red,.01)
box('Ribbon across',(0,0,.212),(.287,.038,.008),cream,.002)
box('Ribbon length',(0,0,.213),(.038,.258,.009),cream,.002)
box('Ribbon front',(0,-.124,.096),(.038,.006,.19),cream,.002)
box('Ribbon side',(.139,0,.096),(.006,.038,.19),cream,.002)
for side in (-1,1):
    tube('Bow loop',[(side*(.045+.045*math.cos(i*math.tau/24)),.025*math.sin(i*math.tau/24),.23+.02*math.sin(i*math.tau/24)) for i in range(25)],.009,green)
sphere('Bow knot',(0,0,.23),(.017,.017,.014),green)
complete('christmas-wrapped-gift','Presente com laço')
cone('Globe base',(0,0,.026),.14,.14,.052,wood)
cone('Snow cushion',(0,0,.06),.125,.125,.025,cream)
fir(.47,(0,0,.065))
for x,y,z in [(-.065,-.045,.12),(.065,-.02,.18),(-.035,.045,.22),(.045,.045,.125)]:sphere('Snow dot',(x,y,z),(.006,)*3,cream)
globe=complete('christmas-snow-globe','Globo de neve')
glass=mat('christmas_glass','B9D5D6')
glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.22
glass.diffuse_color=(*glass.diffuse_color[:3],.22)
glass.surface_render_method='DITHERED'
shell=sphere('Glass dome',(0,0,.20),(.13,)*3,glass);shell.parent=globe;parts.clear()
bpy.ops.object.select_all(action='DESELECT')
for obj in [globe]+list(globe.children):obj.select_set(True)
bpy.context.view_layer.objects.active=shell
bpy.ops.export_scene.gltf(filepath=str(OUT/'christmas-snow-globe.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_cameras=False,export_lights=False,export_animations=False)
# Front-facing library ornaments, rendered from geometry with the same matte materials.
path=[(0,0,.025+i*.25/24) for i in range(25)]
path += [(.065-.065*math.cos(i*math.pi/28),0,.275+.065*math.sin(i*math.pi/28)) for i in range(1,29)]
vertices=[];faces=[]
for i,point in enumerate(path):
    tangent=(Vector(path[min(i+1,len(path)-1)])-Vector(path[max(0,i-1)])).normalized()
    sideways=tangent.cross(Vector((0,1,0))).normalized()
    for j in range(16):
        a=j*math.tau/16;vertices.append(Vector(point)+.019*(Vector((0,math.cos(a),0))+sideways*math.sin(a)))
for i in range(len(path)-1):
    for j in range(16):faces.append((i*16+j,i*16+(j+1)%16,(i+1)*16+(j+1)%16,(i+1)*16+j))
faces += [tuple(reversed(range(16))),tuple(range((len(path)-1)*16,len(path)*16))]
mesh=bpy.data.meshes.new('Continuous striped candy');mesh.from_pydata(vertices,[],faces);mesh.update()
obj=bpy.data.objects.new('Continuous striped candy',mesh);scene.collection.objects.link(obj);finish_part(obj,red);mesh.materials.append(cream)
for poly in mesh.polygons:
    poly.material_index=(poly.index//16//4)%2;poly.use_smooth=True
complete('christmas-candy-cane','Bengala doce')
cone('Hat cuff',(0,0,.025),.11,.11,.05,cream)
vertices=[];faces=[];rings=[(0,.04,.10),(0,.12,.087),(.018,.21,.053),(.063,.26,.025),(.108,.235,.002)]
for x,z,r in rings:
    for i in range(32):
        a=i*math.tau/32;vertices.append((x+r*math.cos(a),r*math.sin(a),z))
for j in range(len(rings)-1):
    for i in range(32):n=(i+1)%32;faces.append((j*32+i,j*32+n,(j+1)*32+n,(j+1)*32+i))
mesh=bpy.data.meshes.new('Folded hat');mesh.from_pydata(vertices,[],faces);mesh.update()
obj=bpy.data.objects.new('Folded hat',mesh);scene.collection.objects.link(obj)
for poly in mesh.polygons:poly.use_smooth=True
finish_part(obj,red);sphere('Hat pompom',(.108,0,.231),(.029,)*3,cream)
complete('christmas-santa-hat','Gorro de Natal')
outline=[(-.065,.34),(.065,.34),(.065,.125),(.14,.11),(.17,.075),(.165,.035),(.13,.015),(-.035,.015),(-.065,.05)]
vertices=[(x,y,z) for y in (-.027,.027) for x,z in outline];n=len(outline)
faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
mesh=bpy.data.meshes.new('Soft stocking');mesh.from_pydata(vertices,[],faces);mesh.update()
obj=bpy.data.objects.new('Soft stocking',mesh);scene.collection.objects.link(obj);finish_part(obj,red,.012)
box('Stocking cuff',(0,0,.335),(.15,.07,.065),cream,.012)
star((-.003,-.034,.20),.035,.008,gold)
complete('christmas-stocking','Meia de Natal')
# Export the catalog from actual world-free geometry, including the glass dome.
manifest=[]
for index,root in enumerate(roots):
    for obj in root.children:obj.hide_render=True
    points=[obj.matrix_local@v.co for obj in root.children if obj.type=='MESH' for v in obj.data.vertices]
    coords=[(p.x,p.z,-p.y) for p in points]
    bounds={key:[fn(p[i] for p in coords) for i in range(3)] for key,fn in [('min',min),('max',max)]}
    manifest.append({'id':assets[index]['id'],'name':assets[index]['label'],'bounds':bounds,'kind':'room' if index<3 else 'library','bytes':(OUT/(assets[index]['id']+'.glb')).stat().st_size})
bpy.ops.object.camera_add();camera=bpy.context.object;camera.data.type='ORTHO';scene.camera=camera
bpy.ops.object.light_add(type='AREA',location=(-3,-4,6));light=bpy.context.object;light.data.energy=450;light.data.size=4
light.rotation_euler=(Vector((0,0,.15))-light.location).to_track_quat('-Z','Y').to_euler()
scene.render.film_transparent=True;scene.render.resolution_x=scene.render.resolution_y=640
for root,asset in zip(roots,manifest):
    for obj in root.children:obj.hide_render=False
    bounds=asset['bounds'];target=Vector((0,0,(bounds['min'][1]+bounds['max'][1])/2))
    camera.data.ortho_scale=max(bounds['max'][i]-bounds['min'][i] for i in range(3))*1.55
    angles=(45,135,225,315) if asset['kind']=='room' else (0,)
    for index,angle in enumerate(angles):
        a=math.radians(angle)
        camera.location=target+Vector((3*math.sin(a),-3*math.cos(a),math.sqrt(6) if asset['kind']=='room' else .12))
        camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(OUT/(asset['id']+('-view-'+str(index+1) if asset['kind']=='room' else '')+'.png'))
        bpy.ops.render.render(write_still=True)
    for obj in root.children:obj.hide_render=True
(OUT/'manifest.json').write_text(json.dumps({'campaign':'natal-2026','assets':manifest},indent=2,ensure_ascii=False)+'\n')
for index,root in enumerate(roots):
    root.location=((index%3)*.5,(index//3)*.65,0)
    for obj in root.children:obj.hide_render=False
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'christmas-cozy.blend'))
result={'models':3,'libraryOrnaments':3,'file':bpy.data.filepath}
