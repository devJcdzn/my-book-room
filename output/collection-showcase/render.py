"""Render catalogue assets from shipped GLBs; source collections remain untouched."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
ROOT=Path('/Users/lopesjean/Projects/my-book-room'); OUT=ROOT/'output/collection-showcase'; H=math.sqrt(2/3)
BASE=ROOT/'output/room-3d-prototype/glb'; THEMES=ROOT/'output/room-collections'
COLLECTIONS=[
 ('original','Original','CCD6DD','B8C4CC','A49C90','4D473D'),
 ('botanic','Botânica','A7B595','929F80','E5C99F','B58D63'),
 ('atelier','Ateliê','D6B2A1','BE9685','D7B181','B68C5A'),
 ('library','Biblioteca','D8C6AF','BEA990','957258','76523C'),
 ('observatory','Observatório','34465E','26364B','CCB58A','A58A62'),
 ('teahouse','Casa de Chá','E4DAC1','C5BAA0','BC9C75','96764F')]
def recolor(m,hex):
 rgb=[int(hex[i:i+2],16)/255 for i in (0,2,4)]; rgb=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb]
 m.diffuse_color=(*rgb,1)
 if m.use_nodes:m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*rgb,1)
def load(path,scene):
 before=set(scene.objects);bpy.ops.import_scene.gltf(filepath=str(path));new=set(scene.objects)-before
 roots=[o for o in new if o.parent not in new]
 root=bpy.data.objects.new(path.stem+' display',None);scene.collection.objects.link(root)
 for o in roots:o.parent=root
 return root
manifest=[]
for key,name,back,left,floor,base in COLLECTIONS:
 scene=bpy.data.scenes.new('Showcase '+name);bpy.context.window.scene=scene
 scene.render.engine='BLENDER_EEVEE';scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='Standard'
 scene.world=bpy.data.worlds.new(name+' showcase world');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.7
 for filename,loc,rotation in [('piso',(0,0,0),0),('parede-esquerda',(-3,0,0),math.pi/2),('parede-direita',(0,3,0),0)]:
  root=load(BASE/(filename+'.glb'),scene);root.location=loc;root.rotation_euler.z=rotation
  for o in root.children_recursive:
   if o.type=='MESH':
    for i,material in enumerate(o.data.materials):
     m=material.copy();o.data.materials[i]=m
     color={'cozy_wall_left':left,'cozy_wall_right':back,'cozy_floor':floor,'cozy_border':base}.get(m.name.split('.')[0])
     if color:recolor(m,color)
 categories={'desk':'mesa','seat':'cadeira','bookcase':'estante','lamp':'luminaria','pillow':'almofada','frame':'quadro','rug':'tapete'}
 positions={'desk':(0,-.25,.045),'seat':(-.15,-1.4,.045),'bookcase':(1.8,2.55,0),'lamp':(-1.9,1.8,0),'pillow':(1.8,-2.1,0),'frame':(-.5,2.92,1.4),'rug':(0,-.5,.005),'window':(-2.92,.6,1.05)}
 for category,old in categories.items():
  path=THEMES/(key+'-'+category+'.glb')
  if category=='rug' and key in ['library','atelier']:path=THEMES/(key+'-oval-rug.glb')
  if category=='rug' and key in ['observatory','teahouse']:path=THEMES/(key+'-round-rug.glb')
  if not path.exists():path=BASE/(old+'.glb')
  root=load(path,scene);root.location=positions[category]
  if category in ['desk','seat','pillow']:root.scale=(1.04,)*3 if category=='desk' else (.9,)*3
  if category=='rug' and key=='atelier':
   for o in root.children_recursive:
    if o.type=='MESH':
     for i,material in enumerate(o.data.materials):
      role=material.name.split('.')[0]
      color='C08A72' if role in ['cozy_rug','botanic_sage','library_wine'] else 'EEE1C9' if role in ['cozy_border','botanic_cream','library_parchment'] else None
      if color:
       m=material.copy();o.data.materials[i]=m;recolor(m,color)
  if category=='frame':root.scale=(.7/.65,.7/.85,1)
  if category=='frame' and key=='library':
   for o in root.children_recursive:
    if o.type=='MESH':
     for m in o.data.materials:
      if m.name.split('.')[0]=='cozy_wood':recolor(m,'85603F')
 if key!='original':
  root=load(THEMES/(key+'-window.glb'),scene);root.location=positions['window'];root.rotation_euler.z=math.pi/2
 else:
  # The original window uses the app's simple timber surround, glass and mullion.
  material=bpy.data.materials.new('Original window wood');material.use_nodes=True;recolor(material,'E7AE69')
  glass=bpy.data.materials.new('Original window glass');glass.use_nodes=True;recolor(glass,'A8C7C3')
  def box(loc,size,mat):
   bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
  for y in (-.04,1.24):box((-2.91,y,1.64),(.10,.09,1.15),material)
  for z in (1.08,2.20):box((-2.91,.6,z),(.10,1.3,.07),material)
  box((-2.94,.6,1.64),(.015,1.2,1.05),glass);box((-2.85,.6,1.64),(.1,.05,1.05),material);box((-2.86,.6,1.04),(.16,1.4,.06),material)
  outline=bpy.data.materials.new('Original window outline');outline.use_nodes=True;recolor(outline,'382B20')
  def line(points,closed=False):
   curve=bpy.data.curves.new('Window continuous contour','CURVE');curve.dimensions='3D';curve.bevel_depth=.012;curve.bevel_resolution=2
   spline=curve.splines.new('POLY');spline.points.add(len(points)-1)
   for point,co in zip(spline.points,points):point.co=(*co,1)
   spline.use_cyclic_u=closed;obj=bpy.data.objects.new('Window contour',curve);scene.collection.objects.link(obj);curve.materials.append(outline)
  for ymin,ymax,zmin,zmax in [(-.085,1.285,1.045,2.235),(.005,1.195,1.115,2.165)]:
   line([(-2.855,ymin,zmin),(-2.855,ymax,zmin),(-2.855,ymax,zmax),(-2.855,ymin,zmax)],True)
  for y in (.575,.625):line([(-2.795,y,1.115),(-2.795,y,2.165)])
 top=(.65 if key=='teahouse' else 1.2)*H*1.04+.045
 for filename,loc,scale in [('planta',(.45,-.1,top),.6),('livro-aberto',(-.35,-.25,top),.8)]:
  root=load(BASE/(filename+'.glb'),scene);root.location=loc;root.scale=(scale,)*3
 bpy.ops.object.camera_add();camera=bpy.context.object;camera.data.type='ORTHO';scene.camera=camera
 for loc,energy in [((-3,-4,7),850),((4,-2,5),300)]:
  bpy.ops.object.light_add(type='AREA',location=loc);light=bpy.context.object;light.data.energy=energy;light.data.size=5;light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat('-Z','Y').to_euler()
 for variant,w,h,target,scale in [('complete',1600,1600,(0,0,1),9.8),('portrait',1200,1600,(0,0,1),12),('detail',1600,1200,(0,0,1),11.5)]:
  camera.location=Vector(target)+Vector((9,-7,math.sqrt(130)/math.sqrt(3))) if variant=='detail' else Vector(target)+Vector((9,-9,math.sqrt(162)/math.sqrt(3)));camera.rotation_euler=(Vector(target)-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.ortho_scale=scale
  scene.render.resolution_x=w*2;scene.render.resolution_y=h*2;scene.render.resolution_percentage=100
  path=OUT/(key+'-'+variant+'.png');scene.render.filepath=str(path);bpy.ops.render.render(write_still=True)
  manifest.append({'collection':key,'name':name,'variant':variant,'file':path.name,'width':w,'height':h,'transparent':True})
  print('SHOWCASE_DONE',path.name,flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'collections-showcase.blend'))
(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
