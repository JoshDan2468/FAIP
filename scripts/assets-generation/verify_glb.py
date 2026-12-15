"""Read exported GLB metadata independently of Blender; no rendering claims."""
from pathlib import Path
import json,struct,itertools
root=Path(__file__).resolve().parents[2]
out=root/'apps/web/public/models/faip-proof'
report=[]
for f in sorted(out.glob('*.glb')):
    b=f.read_bytes();magic,version,size=struct.unpack_from('<4sII',b)
    assert magic==b'glTF' and version==2 and size==len(b)
    d=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
    lo=[1e9]*3;hi=[-1e9]*3;tri=0
    for n in d['nodes']:
        assert 'matrix' not in n
        t=n.get('translation',[0,0,0])
        q=n.get('rotation',[0,0,0,1]);s=n.get('scale',[1,1,1]);x,y,z,w=q
        matrix=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
        for p in d['meshes'][n['mesh']]['primitives']:
            a=d['accessors'][p['attributes']['POSITION']]
            assert 'TEXCOORD_0' in p['attributes']
            tri+=d['accessors'][p['indices']]['count']//3
            for corner in itertools.product(*zip(a['min'],a['max'])):
                transformed=[sum(matrix[i][j]*corner[j]*s[j] for j in range(3))+t[i] for i in range(3)]
                for i in range(3):lo[i]=min(lo[i],transformed[i]);hi[i]=max(hi[i],transformed[i])
    report.append(dict(file=f.name,bytes=len(b),triangles=tri,boundsMin=lo,boundsMax=hi,meshNodes=len(d['nodes']),materials=[m['name'] for m in d['materials']],validHeader=True,uvsPresent=True))
target=root/'evidence/faip-asset-based-proof/source/glb-validation.json'
target.write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
