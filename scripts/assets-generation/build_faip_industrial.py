"""Original FAIP illustrative industrial meshes; Blender 5 background authoring."""
import bpy, math, json
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'apps/web/public/models/faip-proof'
SOURCE=ROOT/'evidence/faip-asset-based-proof/source'
stats=[]

def reset():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    global mats
    mats={}
    for name,col,metal,rough in [('PaintedYellow',(0.72,.40,.035,1),.5,.32),('Steel',(.38,.43,.47,1),.92,.27),('DarkSteel',(.075,.095,.11,1),.85,.36),('Insulation',(.58,.48,.29,1),.05,.83),('Rubber',(.015,.025,.029,1),.02,.75)]:
        m=bpy.data.materials.new('FAIP_'+name); m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=col; p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough
        mats[name]=m

def finish(o,mat,bevel=0):
    o.data.materials.append(mats[mat]); bpy.context.view_layer.objects.active=o
    if bevel:
        mod=o.modifiers.new('Machined edge radii','BEVEL'); mod.width=bevel; mod.segments=3
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in o.data.polygons: p.use_smooth=True
    if bevel:
        normal=o.modifiers.new('Weighted machined face normals','WEIGHTED_NORMAL');normal.keep_sharp=True;normal.weight=50
        bpy.ops.object.modifier_apply(modifier=normal.name)
    return o

def cube(pos,scale,mat='PaintedYellow',bevel=.04):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos); o=bpy.context.object; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,mat,bevel)

def cyl(pos,r,depth,mat='Steel',axis='Z',vertices=48,bevel=.018):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=r,depth=depth,location=pos)
    o=bpy.context.object
    if axis=='X':o.rotation_euler[1]=math.pi/2
    if axis=='Y':o.rotation_euler[0]=math.pi/2
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,mat,bevel)

def tube(points,r,mat='Rubber'):
    c=bpy.data.curves.new('Bent tubing','CURVE'); c.dimensions='3D'; c.resolution_u=12; c.bevel_depth=r; c.bevel_resolution=3
    s=c.splines.new('BEZIER'); s.bezier_points.add(len(points)-1)
    for p,co in zip(s.bezier_points,points):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    o=bpy.data.objects.new('Formed tube',c);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.convert(target='MESH');o.select_set(False);finish(o,mat)

def ring(pos,inner,outer,length,mat='Steel',axis='X',arc=2*math.pi,start=0,segments=80):
    verts=[];faces=[]
    for x in [-length/2,length/2]:
        for r in [inner,outer]:
            for i in range(segments+1):
                a=start+arc*i/segments;v=(x,r*math.cos(a),r*math.sin(a))
                if axis=='Z':v=(v[1],v[2],v[0])
                verts.append(tuple(v[j]+pos[j] for j in range(3)))
    n=segments+1
    for i in range(segments):
        for a,b in [(0,n),(2*n,3*n),(0,2*n),(n,3*n)]:faces.append((a+i,a+i+1,b+i+1,b+i))
    if arc<6.28:
        faces.extend([(0,n,3*n,2*n),(n-1,2*n-1,4*n-1,3*n-1)])
    mesh=bpy.data.meshes.new('Machined annular assembly');mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new('Annular layer',mesh);bpy.context.collection.objects.link(o);finish(o,mat,.008)

def bolts(z,r,count=12,axis='Z',x=0):
    for i in range(count):
        a=2*math.pi*i/count
        pos=(r*math.cos(a),r*math.sin(a),z) if axis=='Z' else (x,r*math.cos(a),z+r*math.sin(a))
        cyl(pos,.065,.065,'Steel',axis,6,.008)
        p=list(pos);p[2 if axis=='Z' else 0]-=.047
        cyl(p,.085,.025,'DarkSteel',axis,32,.004)

def wheel(pos,r=.42):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=.038,major_segments=48,minor_segments=10,location=pos,rotation=(math.pi/2,0,0))
    finish(bpy.context.object,'PaintedYellow')
    cyl(pos,.10,.18,'Steel','Y')
    for i in range(5):
        a=2*math.pi*i/5
        tube([pos,(pos[0]+r*.94*math.cos(a),pos[1],pos[2]+r*.94*math.sin(a))],.027,'PaintedYellow')

def export(name):
    # Apply authored geometry and UVs, then batch by PBR material (five draw calls maximum).
    for o in list(bpy.context.scene.objects):
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
        if o.type=='MESH':
            bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.015);bpy.ops.object.mode_set(mode='OBJECT')
    for m in mats.values():
        objs=[o for o in bpy.context.scene.objects if o.type=='MESH' and m.name in [x.name for x in o.data.materials]]
        if not objs:continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:o.select_set(True)
        bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();objs[0].name=m.name
        objs[0]['illustrative']=True;objs[0]['license']='Original FAIP geometry, generated for this project'
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/(name+'.blend')))
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_yup=True,export_apply=True,export_extras=True)
    tri=0;vertices=0
    for o in bpy.context.scene.objects:
        o.data.calc_loop_triangles();tri+=len(o.data.loop_triangles);vertices+=len(o.data.vertices)
    stats.append(dict(file=name+'.glb',triangles=tri,vertices=vertices,meshObjects=len(bpy.context.scene.objects),bytes=(OUT/(name+'.glb')).stat().st_size))

reset()
# Stacked valve tree: flange machining, bolt patterns, bonnets, wheel stems, flying leads.
cube((0,0,.08),(2.7,2.1,.16),'DarkSteel')
for x in [-1,1]:
    for y in [-.75,.75]:
        cube((x,y,.19),(.48,.48,.16));cyl((x,y,.30),.11,.13,'Steel',vertices=6)
cyl((0,0,.65),.47,1,'PaintedYellow')
for z in [1.05,2.05,3.05,4.0]:
    cyl((0,0,z),.62,.16,'PaintedYellow');bolts(z+.115,.51)
for z in [1.55,2.6,3.55]:
    cube((0,0,z),(1.08,.87,.65));cyl((0,0,z+.46),.31,.40,'PaintedYellow')
    for x in [-.40,.40]:
        for zz in [-.22,.22]:cyl((x,-.475,z+zz),.057,.07,'Steel','Y',6,.006)
    cyl((.8,0,z),.22,.65,'PaintedYellow','X');cyl((1.08,0,z),.34,.12,'PaintedYellow','X')
    bolts(z,.275,8,'X',1.16)
cyl((0,0,4.45),.19,.75,'PaintedYellow');cyl((0,-.21,4.55),.10,.48,'Steel','Y');wheel((0,-.48,4.55))
cyl((0,0,5.0),.095,.45,'Steel');wheel((0,-.08,5.28),.34)
cube((-.9,-.1,1.1),(.55,.58,.7));cube((-.9,-.414,1.12),(.35,.035,.40),'DarkSteel',.015)
for i in range(6):
    y=-.55+i*.19
    tube([(-.9,y,1),(-1.15,y,.55),(-1.55,y,.20),(-2.5-i*.1,y,.13)],.028)
for side in [-1,1]:
    tube([(side*.9,0,2.6),(side*1.5,0,2.6),(side*1.8,.1,1.8),(side*1.8,.1,.3),(side*2.6,.1,.18)],.12,'PaintedYellow')
    for i in range(3):tube([(side*.45,.35,3.5-i*.65),(side*1.2,.6,3.1-i*.6),(side*1.35,.7,.4),(side*2.4,.8+i*.18,.12)],.025,'PaintedYellow')
export('manifold')

reset()
ring((0,0,0),1,1.16,.30,'PaintedYellow');ring((-.18,0,0),1,1.24,.10);ring((.18,0,0),1,1.24,.10)
for x in [-.25,.25]:bolts(0,1.13,16,'X',x)
ring((0,0,-.08),1.17,1.32,.55,'DarkSteel',arc=math.pi,start=math.pi)
for y in [-.82,.82]:
    cube((0,y,-1.48),(.50,.18,.70),'Steel');cube((0,y,-1.88),(1.2,.55,.16),'DarkSteel')
    for x in [-.40,.40]:cyl((x,y,-1.75),.07,.14,'Steel',vertices=6)
export('collar-saddle')

for mode in ['external','cutaway','section']:
    reset();length=.65 if mode=='section' else 8
    for inner,outer,mat in [(1,1.15,'Insulation'),(1.15,1.185,'Steel'),(1.185,1.27,'PaintedYellow')]:
        if mode=='cutaway':
            # Open longitudinal inspection sector; full cuffs remain at both ends.
            ring((0,0,0),inner,outer,length-.8,mat,arc=math.pi*1.46,start=math.pi*1.02)
            for x in [-3.8,3.8]:ring((x,0,0),inner,outer,.4,mat)
        else:ring((0,0,0),inner,outer,length,mat)
    export('jacket-'+mode)
(OUT/'manifest.json').write_text(json.dumps({'generator':'Blender 5.1 Python','license':'Original FAIP geometry; no third-party mesh content','coordinateContract':'glTF +X pipe axis; nominal inner jacket radius 1. Upright manifold +Y. Accessories and layers illustrative.','assets':stats},indent=2))
print('FAIP_ASSET_STATS '+json.dumps(stats))
