"""Build the first catalogue variant without modifying the approved collection."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections')
H=math.sqrt(2/3)
original=bpy.context.window.scene
previous=bpy.data.scenes.get('Botânica catalogue')
if previous:
    for obj in list(previous.objects):bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Botânica catalogue')
bpy.context.window.scene=scene
parts=[]
def material(name,color):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    srgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
    rgb=[c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in srgb]
    rgb=[v*.82 for v in rgb] if name=='botanic_back' else rgb
    mat.diffuse_color=(*rgb,1)
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Roughness'].default_value=1
    shader.inputs['Specular IOR Level'].default_value=0
    mat.use_backface_culling=True
    return mat
wood=material('botanic_wood','D8AE78')
back=material('botanic_back','899B78')
def box(loc,dims,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(loc[0],loc[1],loc[2]*H))
    obj=bpy.context.object;obj.dimensions=(dims[0],dims[1],dims[2]*H)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=obj.modifiers.new('Soft edge','BEVEL');mod.width=.008;mod.segments=1
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.data.materials.append(mat);parts.append(obj)
for x in (-.76,.76):box((x,0,1.3),(.08,.6,2.6),wood)
box((0,.27,1.3),(1.44,.06,2.6),back)
for z in (.04,.67,1.3,1.93,2.56):box((0,0,z),(1.44,.6,.08),wood)
# Dividers alternate in two levels; no decorative seams or intersecting shelves.
for level,x in ((0,.15),(2,-.15)):
    box((x,-.02,.355+level*.63),(.055,.54,.55),wood)
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:obj.select_set(True)
bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join()
body=bpy.context.object;body.name='botanic-bookcase'
scene.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR');body.data.update()
vertices=[]
for v in body.data.vertices:
    co=v.co+v.normal*.018
    # Keep bottom contour above the support plane, including rugs.
    co.z=max(.004,co.z)
    vertices.append(co)
mesh=bpy.data.meshes.new('botanic-bookcase-outline')
faces=[tuple(reversed(p.vertices[:])) for p in body.data.polygons]
# Real front contacts, merged into the single outline mesh/material.
for z in (.04,.67,1.3,1.93,2.56):
    points=[Vector((x,-.305,(z+dz)*H)) for x,dz in [(-.725,-.04),(.725,-.04),(.725,.04),(-.725,.04)]]
    start=len(vertices)
    for i,p in enumerate(points):
        tangent=(points[(i+1)%4]-points[(i-1)%4]).normalized()
        radial=tangent.cross(Vector((0,1,0))).normalized()
        for j in range(6):
            a=j*math.tau/6
            vertices.append(p+.007*(radial*math.cos(a)+Vector((0,math.sin(a),0))))
    for i in range(4):
        for j in range(6):faces.append((start+i*6+j,start+((i+1)%4)*6+j,start+((i+1)%4)*6+(j+1)%6,start+i*6+(j+1)%6))
mesh.from_pydata(vertices,[],faces);mesh.update()
outline=bpy.data.objects.new('botanic-bookcase-outline',mesh);scene.collection.objects.link(outline)
mesh.materials.append(bpy.data.materials['cozy_outline'])
root=bpy.data.objects.new('botanic-bookcase-root',None);scene.collection.objects.link(root)
body.parent=root;outline.parent=root
root['footprint']=[1.6,.6];root['height_tiles']=2.6
bpy.ops.object.select_all(action='DESELECT')
for obj in (root,body,outline):obj.select_set(True)
bpy.context.view_layer.objects.active=body
bpy.ops.export_scene.gltf(filepath=str(OUT/'botanic-bookcase.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=True)
for obj in (body,outline):obj.data.calc_loop_triangles()
triangles=sum(len(obj.data.loop_triangles) for obj in (body,outline))
scene.render.engine='BLENDER_EEVEE';scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=True
scene.view_settings.view_transform='Standard'
scene.world=bpy.data.worlds.new('Botanic world');scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.8
bpy.ops.object.camera_add(location=(5,-7,5))
camera=bpy.context.object;camera.data.type='ORTHO';camera.data.ortho_scale=3.25
camera.rotation_euler=(Vector((0,0,1.05))-camera.location).to_track_quat('-Z','Y').to_euler();scene.camera=camera
bpy.ops.object.light_add(type='AREA',location=(-3,-4,7));light=bpy.context.object;light.data.energy=1100;light.data.size=5
light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='AREA',location=(3,-4,4));fill=bpy.context.object;fill.data.energy=550;fill.data.size=5;fill.rotation_euler=(Vector((0,0,1))-fill.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(OUT/'botanic-bookcase.png');bpy.ops.render.render(write_still=True)
manifest={'collection':'botanic','reference':'botanic-reference.png','assets':[{'modelId':'botanic-bookcase','file':'botanic-bookcase.glb','preview':'botanic-bookcase.png','footprint':[1.6,.6],'height_tiles':2.6,'triangles':triangles,'bytes':(OUT/'botanic-bookcase.glb').stat().st_size,'material_primitives':3}], 'device_validation':'pending'}
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
bpy.context.window.scene=original
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'botanic-collection.blend'))
result=manifest
