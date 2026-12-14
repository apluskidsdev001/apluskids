import bpy,math,random,os
from math import sin,cos,pi
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'colliders');os.makedirs(OUT,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def make(name,v,f,export=True):
 d=bpy.data.meshes.new(name);d.from_pydata(v,[],f);d.update();o=bpy.data.objects.new(name,d);bpy.context.scene.collection.objects.link(o)
 if export:
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb',export_format='GLB',use_selection=True,export_animations=False)
 return o
def island(name,rx,ry,h,n,seed):
 rng=random.Random(seed);a=[i*2*pi/n for i in range(n)];rad=[rng.uniform(.88,1.08) for _ in a]
 v=[(r*rx*rad[i]*cos(t),r*ry*rad[i]*sin(t),z) for r,z in [(.18,0),(.77,h*.47),(.97,h)] for i,t in enumerate(a)]
 f=[tuple(reversed(range(n))),tuple(2*n+i for i in range(n))]
 for k in range(2):
  for i in range(n):
   j=(i+1)%n;f.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i))
 make(name,v,f)
island('01_Island_Large_COL',3.2,2.6,1.9,22,5)
island('02_Island_Medium_COL',2,1.65,1.35,17,10)
island('03_Island_Small_COL',.97,.85,.7,12,17)
make('04_Ramp_COL',[(-1,-1.5,0),(1,-1.5,0),(1,1.5,0),(-1,1.5,0),(-1,-1.5,.12),(1,-1.5,.12),(1,1.5,1.4),(-1,1.5,1.4)],[(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)])
# Reconstruct terrain surface, excluding small climbing ledges (can be gameplay anchors).
rng=random.Random(9);n=10;a=[2*pi*i/n for i in range(n)];v=[]
for z,s in [(0,1.0),(.55,1.13),(1.2,.98),(1.85,1.04),(2.43,.91),(2.55,.93)]:
 for ang in a:v.append((1.25*s*cos(ang)+rng.uniform(-.08,.08),.8*s*sin(ang)+rng.uniform(-.06,.06),z))
f=[tuple(reversed(range(n))),tuple(5*n+i for i in range(n))]
for k in range(5):
 for i in range(n):
  j=(i+1)%n;f.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i))
make('05_Cliff_COL',v,f)
# continuous simplified bridge deck approximates planked surface; no rope collision
v=[];f=[]
for i in range(9):
 x=-1.98+3.96*i/8;z=.06+.21*(abs(x)/2)**2
 v.extend([(x,-.575,z-.06),(x,.575,z-.06),(x,-.575,z+.06),(x,.575,z+.06)])
for i in range(8):
 a=4*i;b=a+4
 f.extend([(a,a+1,b+1,b),(a+2,b+2,b+3,a+3),(a,b,b+2,a+2),(a+1,a+3,b+3,b+1)])
f.extend([(0,2,3,1),(32,33,35,34)])
make('08_Rope_Bridge_COL',v,f)
