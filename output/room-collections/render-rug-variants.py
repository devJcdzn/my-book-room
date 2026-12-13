"""Catalogue previews for theme variants; the app shares the existing GLB shapes."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
OUT=Path('/Users/lopesjean/Projects/my-book-room/output/room-collections')
original=bpy.data.scenes['Cozy Sprite Prototype']
previous=bpy.data.scenes.get('Rug theme catalogue')
if previous:
    for obj in list(previous.objects):bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.scenes.remove(previous)
scene=bpy.data.scenes.new('Rug theme catalogue');bpy.context.window.scene=scene
scene.render.engine='BLENDER_EEVEE';scene.view_settings.view_transform='Standard';scene.render.resolution_x=512;scene.render.resolution_y=512;scene.render.resolution_percentage=100;scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
scene.world=bpy.data.scenes['Biblioteca rugs'].world
bpy.ops.object.camera_add(location=(5,-5,50**.5/3**.5));camera=bpy.context.object;camera.data.type='ORTHO';camera.rotation_euler=(-camera.location).to_track_quat('-Z','Y').to_euler();scene.camera=camera
for loc,energy in [((-3,-4,7),700),((4,-2,5),300)]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=energy;o.data.size=5;o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
def rgb(color,factor=1):
    values=[int(color[i:i+2],16)/255 for i in (0,2,4)]
    return [(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)*factor for c in values]
roots=[];manifest=[]
for shape,width,depth in [('rectangle',3,2.4),('round',2.4,2.4),('oval',3,2.2),('runner',3.2,1.2)]:
    for theme,cloth,border in [('isometric','8E8492','DEC39D'),('botanic','8FAD82','EBDDC1'),('library','92616B','D8C6A0')]:
        name=theme+'-rug' if shape=='rectangle' else theme+'-'+shape+'-rug'
        source=bpy.data.objects['tapete_root' if shape=='rectangle' and theme=='isometric' else 'botanic-rug-root' if shape=='rectangle' else 'library-'+shape+'-rug-root']
        root=source.copy();root.name='preview-'+name;root.location=(0,0,0);root.rotation_euler=(0,0,0);scene.collection.objects.link(root)
        for child in source.children:
            copy=child.copy();copy.data=child.data.copy();scene.collection.objects.link(copy);copy.parent=root;copy.hide_render=False
            for i,material in enumerate(copy.data.materials):
                role=material.name.split('.')[0]
                is_cloth=role in ('cozy_rug','botanic_sage','library_wine')
                is_border=role in ('cozy_border','botanic_cream','library_parchment')
                if not is_cloth and not is_border:continue
                material=material.copy();copy.data.materials[i]=material
                color=rgb(cloth if is_cloth else border,.88 if is_cloth and theme=='botanic' else 1)
                material.diffuse_color=(*color,1);material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*color,1)
        roots.append(root);manifest.append({'modelId':name,'theme':theme,'shape':shape,'footprint':[width,depth],'preview':name+'.png','shared_geometry':source.name})
for root,variant in zip(roots,manifest):
    for other in roots:
        for child in other.children:child.hide_render=other!=root
    camera.data.ortho_scale=3.9 if variant['shape']=='rectangle' else 3.4
    scene.render.filepath=str(OUT/variant['preview']);bpy.ops.render.render(write_still=True)
for root in roots:
    for child in root.children:child.hide_render=False
(OUT/'rug-variants-manifest.json').write_text(json.dumps(manifest,indent=2));bpy.context.window.scene=original;bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'library-collection.blend'));result={'variants':len(manifest),'new_glbs':0}
