from pathlib import Path
import struct,json,math
root=Path(__file__).resolve().parents[2]
b=(root/'apps/web/public/models/faip-proof/jacket-cutaway.glb').read_bytes();jlen=struct.unpack_from('<I',b,12)[0];d=json.loads(b[20:20+jlen]);binstart=28+jlen
tested=0;wrong=[]
for n in d['nodes']:
 for p in d['meshes'][n['mesh']]['primitives']:
  a=d['accessors'][p['attributes']['POSITION']];v=d['bufferViews'][a['bufferView']];offset=binstart+v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',12)
  assert not any(k in n for k in ['rotation','scale','matrix'])
  vertices=[]
  for i in range(a['count']):
   xyz=struct.unpack_from('<3f',b,offset+i*stride);t=n.get('translation',[0,0,0]);vertices.append([xyz[k]+t[k] for k in range(3)])
  ix=d['accessors'][p['indices']];iv=d['bufferViews'][ix['bufferView']];io=binstart+iv.get('byteOffset',0)+ix.get('byteOffset',0);fmt='H' if ix['componentType']==5123 else 'I';isz=struct.calcsize(fmt)
  for i in range(0,ix['count'],3):
   ids=struct.unpack_from('<3'+fmt,b,io+i*isz);vs=[vertices[k] for k in ids]
   if min(v[0] for v in vs)<-3 and max(v[0] for v in vs)>3:
    for x,y,z in vs:
     if math.hypot(y,z)>1.20:
      tested+=1;angle=math.degrees(math.atan2(z,y))
      if 10<angle<80:wrong.append((x,y,z))
assert tested>100 and not wrong,(tested,wrong[:3])
result={'assertion':'No outer jacket vertices occupy camera-facing +Y/+Z sector (10–80 degrees) in longitudinal inspection region','testedOuterVertices':tested,'wrongSectorVertices':len(wrong),'passed':True}
(root/'evidence/faip-asset-based-proof/source/cutaway-opening-validation.json').write_text(json.dumps(result,indent=2));print(result)
