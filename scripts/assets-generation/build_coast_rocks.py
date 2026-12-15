"""Optimize a Poly Haven CC0 coastal scan for the isolated scene proof."""
import bpy,json
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
source=root/'evidence/faip-asset-based-proof/source'
out=root/'apps/web/public/models/faip-proof'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source/'coast_rocks_01/coast_rocks_01_1k.gltf'))
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
original=sum(len(o.data.polygons) for o in objects)
for o in objects:
    bpy.context.view_layer.objects.active=o
    m=o.modifiers.new('Web proof LOD','DECIMATE');m.ratio=min(1,18000/original);m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
# Normalize longest horizontal extent to six scene units; preserve scanned silhouette.
corners=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box]
lo=Vector(tuple(min(c[i] for c in corners) for i in range(3)));hi=Vector(tuple(max(c[i] for c in corners) for i in range(3)))
factor=6/max(hi.x-lo.x,hi.y-lo.y);offset=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
for o in objects:
    for v in o.data.vertices:v.co=(o.matrix_world@v.co-offset)*factor
    o.matrix_world.identity();o.name='PolyHaven_CoastRocks_CC0';o['source']='https://polyhaven.com/a/coast_rocks_01';o['license']='CC0-1.0';o['illustrativeEnvironment']=True
for image in bpy.data.images:
    if image.size[0]>512:image.scale(512,512)
    image.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(source/'coast-rocks-optimized.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'coast-rocks.glb'),export_format='GLB',export_yup=True,export_apply=True,export_extras=True,export_image_format='JPEG',export_jpeg_quality=85)
tri=0
for o in objects:o.data.calc_loop_triangles();tri+=len(o.data.loop_triangles)
data={'source':'https://polyhaven.com/a/coast_rocks_01','license':'CC0-1.0','licenseURL':'https://polyhaven.com/license','authors':'Rob Tuytel (photography/processing); Rico Cilliers (cleanup)','modifications':'Blender decimation, ground-centred normalization, 512px JPEG texture repacking','triangles':tri,'bytes':(out/'coast-rocks.glb').stat().st_size,'originalPolygons':original,'boundsBlenderMin':list((lo-offset)*factor),'boundsBlenderMax':list((hi-offset)*factor)}
(source/'coast-rocks-optimization.json').write_text(json.dumps(data,indent=2));print('COAST_ROCKS '+json.dumps(data))
