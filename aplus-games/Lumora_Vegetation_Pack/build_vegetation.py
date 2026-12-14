import bpy,math,random,os,json,struct
from mathutils import Vector,Quaternion
from math import sin,cos,pi
OUT=os.path.dirname(os.path.abspath(__file__))
for d in ('assets','previews','billboards'):os.makedirs(OUT+'/'+d,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene;S.unit_settings.system='METRIC'
def linear(x):return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def color(h):return tuple(linear(int(h[i:i+2],16)/255) for i in (0,2,4))+(1,)
M=bpy.data.materials.new('Lumora_Foliage_VertexColor');M.use_nodes=True
n=M.node_tree.nodes;p=n.get('Principled BSDF');v=n.new('ShaderNodeVertexColor');v.layer_name='Color'
M.node_tree.links.new(v.outputs['Color'],p.inputs['Base Color']);p.inputs['Roughness'].default_value=.83
M.use_backface_culling=False
class Builder:
 def __init__(self,seed):self.v=[];self.f=[];self.c=[];self.s=[];self.r=random.Random(seed)
 def part(self,v,f,colors,smooth=False):
  k=len(self.v);self.v.extend(v)
  for i,face in enumerate(f):
   self.f.append(tuple(k+j for j in face));self.c.append(colors[i] if type(colors)==list else colors);self.s.append(smooth)
 def tube(self,pts,rs,cs,n=7):
  vs=[]
  for i,(p,r) in enumerate(zip(pts,rs)):
   p=Vector(p);d=Vector(pts[min(i+1,len(pts)-1)])-Vector(pts[max(i-1,0)]);q=d.normalized().to_track_quat('Z','Y')
   for j in range(n):
    a=2*pi*j/n;vs.append(tuple(p+q@Vector((r*cos(a),r*sin(a),0))))
  fs=[tuple(reversed(range(n)))];cols=[cs[0]]
  for k in range(len(pts)-1):
   for i in range(n):
    j=(i+1)%n;fs.append((k*n+i,k*n+j,(k+1)*n+j,(k+1)*n+i));cols.append(cs[(i+k)%len(cs)])
  fs.append(tuple((len(pts)-1)*n+i for i in range(n)));cols.append(cs[-1]);self.part(vs,fs,cols,True)
 def ell(self,p,sc,cs,n=9,rows=5,rotate=0,faceted=False):
  vs=[(p[0],p[1],p[2]-sc[2])];fs=[];cols=[]
  for row in range(1,rows):
   phi=-pi/2+pi*row/rows
   for j in range(n):
    a=2*pi*j/n+rotate;rr=1+self.r.uniform(-.075,.075);vs.append((p[0]+sc[0]*cos(phi)*cos(a)*rr,p[1]+sc[1]*cos(phi)*sin(a)*rr,p[2]+sc[2]*sin(phi)))
  top=len(vs);vs.append((p[0],p[1],p[2]+sc[2]))
  for j in range(n):fs.append((0,1+(j+1)%n,1+j));cols.append(cs[0])
  for row in range(rows-2):
   a=1+row*n;b=a+n
   for j in range(n):
    k=(j+1)%n;fs.append((a+j,a+k,b+k,b+j));cols.append(cs[min(len(cs)-1,int((row+1)*len(cs)/(rows-1)))])
  for j in range(n):fs.append((1+(rows-2)*n+j,1+(rows-2)*n+(j+1)%n,top));cols.append(cs[-1])
  self.part(vs,fs,cols,not faceted)
 def leaf(self,base,tip,w,cs,bend=.06):
  a,b=Vector(base),Vector(tip);d=b-a;side=Vector((-d.y,d.x,0))
  if side.length<1e-5:side=Vector((1,0,0))
  side.normalize();mid=(a+b)*.5;ridge=mid+Vector((0,0,bend))
  vs=[tuple(a),tuple(mid-side*w),tuple(b),tuple(mid+side*w),tuple(ridge)]
  self.part(vs,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],[cs[0],cs[0],cs[-1],cs[-1]],True)
 def ringcap(self,center,rings,colors,n=16):
  vs=[]
  for r,z in rings:
   for j in range(n):
    a=j*2*pi/n;vs.append((center[0]+r*cos(a),center[1]+r*sin(a),center[2]+z))
  fs=[tuple(reversed(range(n)))];cc=[colors[0]]
  for row in range(len(rings)-1):
   for j in range(n):
    k=(j+1)%n;fs.append((row*n+j,row*n+k,(row+1)*n+k,(row+1)*n+j));cc.append(colors[min(row,len(colors)-1)])
  fs.append(tuple((len(rings)-1)*n+j for j in range(n)));cc.append(colors[-1]);self.part(vs,fs,cc,True)
 def build(self,name):
  d=bpy.data.meshes.new(name);d.from_pydata(self.v,[],self.f);d.update();d.materials.append(M)
  attr=d.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
  for p,c,smooth in zip(d.polygons,self.c,self.s):
   p.use_smooth=smooth
   for l in p.loop_indices:attr.data[l].color=color(c)
  d.color_attributes.active_color=attr
  o=bpy.data.objects.new(name,d);S.collection.objects.link(o);d.calc_loop_triangles()
  return o
bark=['785139','98633e','bb8859'];green=['397d48','60a951','92c766'];pink=['a85b88','e191bc','ffd4cf'];gold=['bc7930','e3b042','f6d578'];blue=['367b92','57b8bf','a1e0dc'];pine=['225e55','368670','68ad87']
def trunk(b,h,spread=.65):
 pts=[(0,0,0),(-.035,0,h*.25),(.07,.02,h*.59),(.03,.04,h*.88)]
 b.tube(pts,[h*.075,h*.06,h*.042,h*.018],bark,8)
 for i in range(4):
  a=i*pi/2+.3;b.tube([(.02,0,h*.12),(.34*cos(a),.34*sin(a),.04)],[h*.037,.028],bark,6)
 for i in range(4):
  a=i*pi/2+.5;q=(cos(a)*spread,sin(a)*spread,h*(.77+.09*(i%2)))
  b.tube([pts[1+i%2],(q[0]*.5,q[1]*.5,h*.65),q],[h*.035,h*.023,.025],bark,6)
def tree(b,cs,kind):
 if kind=='pine':
  trunk(b,2.8,.38)
  for i in range(4):
   z=.7+i*.55;r=.91-i*.17
   b.ringcap((0,0,z),[(r*.75,0),(r,.15),(r*.68,.47),(.035,.89)],cs,12)
 elif kind=='willow':
  trunk(b,2.65,.8)
  b.ell((0,0,2.35),(1.06,.91,.58),cs,12,6)
  for i in range(11):
   a=i*2*pi/11;rr=.85+b.r.uniform(-.12,.08)
   b.ell((rr*cos(a),rr*sin(a),1.83),(.32,.34,.67+b.r.uniform(-.1,.12)),cs,8,5)
 elif kind=='umbrella':
  trunk(b,2.3,.8)
  for j in range(5):
   a=j*2*pi/5;b.ell((.58*cos(a),.58*sin(a),2.23),(.65,.61,.38),cs,10,5)
  b.ell((0,0,2.49),(.86,.79,.43),cs,12,6)
 else:
  trunk(b,2.45,.66)
  for j in range(5):
   a=j*2*pi/5;b.ell((.57*cos(a),.57*sin(a),2.12+b.r.uniform(-.1,.14)),(.58,.56,.62),cs,10,6)
  b.ell((0,0,2.59),(.72,.67,.66),cs,12,6)
  if kind=='blossom':
   for i in range(15):
    a=b.r.uniform(0,2*pi);r=b.r.uniform(.85,1.04);z=b.r.uniform(2.49,2.67)
    b.ell((r*cos(a),r*sin(a),z),(.11,.1,.11),['e8a0b9','ffd6c9','fff7de'],6,4)
def bush(b,cs,detail=None):
 for x,y,z,r in [(0,0,.33,.46),(.36,.08,.24,.34),(-.34,.05,.26,.34),(0,.3,.22,.3),(0,-.25,.22,.31)]:
  b.ell((x,y,z),(r,r*.85,r*.9),cs,9,5)
 if detail:
  for j in range(10):
   a=j*2*pi/10;rr=.42+.09*(j%2);b.ell((rr*cos(a),rr*sin(a),.35+.08*(j%3)),(.065,.06,.065),detail,7,4)
def mushroom(b,x,y,h,r,cs,spots=False):
 b.tube([(x,y,0),(x+.02,y,h*.4),(x,y,h*.77)],[r*.23,r*.16,r*.21],['c79e77','e4c5a0','f6dfbd'],9)
 z=h*.64
 b.ringcap((x,y,z),[(r*.12,-.035),(r*.85,-.045),(r,0),(r*.89,h*.18),(r*.62,h*.32),(.035,h*.39)],[ 'bc946d','e9d0a6',cs[0],cs[1],cs[2]],16)
 if spots:
  for i in range(8):
   a=i*2*pi/8;rr=r*(.4+.22*(i%2));zz=z+h*(.405-.12*rr/r)
   b.ell((x+rr*cos(a),y+rr*sin(a),zz),(.075*r/.45,.063*r/.45,.024),['ffe8c6','fff3d6'],7,3)
def flower(b,x,y,h,petal,center,n=6):
 b.tube([(x,y,0),(x+.04,y,h*.45),(x,y,h)],[.023,.018,.014],['417348','77a74c'],6)
 for j in range(2):
  a=j*pi+1;b.leaf((x,y,h*.33),(x+.18*cos(a),y+.18*sin(a),h*.52),.055,['3d884a','82c65c'])
 for j in range(n):
  a=j*2*pi/n
  b.ell((x+.13*cos(a),y+.13*sin(a),h+.01),(.105,.09,.042),petal,7,4,rotate=a)
 b.ell((x,y,h+.03),(.095,.095,.052),center,9,4)
def flowers(b,petal,center,n=6):
 for x,y,h in [(0,0,.53),(.19,-.09,.39),(-.2,.12,.46)]:flower(b,x,y,h,petal,center,n)
def fern(b):
 for k in range(7):
  a=k*2*pi/7;d=Vector((cos(a),sin(a),0));side=Vector((-sin(a),cos(a),0))
  pts=[tuple(d*.58*t+Vector((0,0,.11+.49*sin(pi*t*.78)))*t**.55) for t in (0,.25,.5,.75,1)]
  b.tube(pts,[.018,.014,.012,.009,.003],['558244','79a44b'],5)
  for j in range(1,7):
   t=j/7;p=d*.58*t+Vector((0,0,.11+.49*sin(pi*t*.78)))*t**.55
   for sign in (-1,1):
    tip=p+side*sign*(.21*(1-t)+.025)+d*.09+Vector((0,0,.035))
    b.leaf(p,tip,.045*(1-t)+.012,['377e4c','8ac75b'],.016)
def broadleaf(b):
 for i in range(8):
  a=i*2*pi/8;z=.42+.16*(i%3);r=.36+.12*(i%2)
  b.leaf((0,0,.025),(r*cos(a),r*sin(a),z),.15,['397c4b','80bc57'],.11)
def grass(b):
 for i in range(13):
  a=i*2*pi/13;r=.10+b.r.random()*.14;h=.19+b.r.random()*.24
  b.leaf((r*.25*cos(a),r*.25*sin(a),0),(r*cos(a),r*sin(a),h),.025,['568738','b1d35a'],.012)
def vine(b):
 for k in range(3):
  x=(k-1)*.19;pts=[(x+.06*sin(j*.9+k),0,-j*.18) for j in range(9)]
  b.tube(pts,[.023-j*.0015 for j in range(9)],['50763c','7b9d43'],6)
  for j,p in enumerate(pts[1:]):
   sign=(-1)**j;b.leaf(p,(p[0]+sign*.18,-.04,p[2]-.10),.07,['3c854b','89bf5d'],.035)
spec=[
('Tree_Emerald','Emerald tree','tree',lambda b:tree(b,green,'round')),
('Tree_Blossom','Pink blossom tree','tree',lambda b:tree(b,pink,'blossom')),
('Tree_Golden_Umbrella','Golden umbrella tree','tree',lambda b:tree(b,gold,'umbrella')),
('Tree_Moonwillow','Moon willow','tree',lambda b:tree(b,blue,'willow')),
('Tree_Cloudpine','Cloudpine','tree',lambda b:tree(b,pine,'pine')),
('Bush_Emerald','Emerald shrub','bush',lambda b:bush(b,green)),
('Bush_Berry','Ruby berry shrub','bush',lambda b:bush(b,green,['ae3c48','ee6f68','ff9d7c'])),
('Bush_Blossom','Blossom shrub','bush',lambda b:bush(b,['3c8155','67ad5c','9fd17e'],['c258a0','efa5d5','ffe0e8'])),
('Mushroom_Red','Spotted mushroom','mushroom',lambda b:mushroom(b,0,0,.68,.43,['b6423d','e45f46','f8935a'],True)),
('Mushroom_Golden','Golden mushroom','mushroom',lambda b:mushroom(b,0,0,.58,.35,['bb752c','edb43f','ffda73'])),
('Mushroom_Amethyst','Amethyst mushroom','mushroom',lambda b:mushroom(b,0,0,.69,.38,['744e9f','a878ce','d4adf2'],True)),
('Mushroom_Cluster','Forest mushroom cluster','mushroom',lambda b:[mushroom(b,x,y,h,r,['ad6e3c','dca362','f0c887']) for x,y,h,r in [(0,0,.5,.27),(.26,.05,.32,.16),(-.22,.1,.38,.19)]]),
('Flower_Daisy','White daisies','flower',lambda b:flowers(b,['ede4c8','fff9e8'],['d99821','ffe05d'],7)),
('Flower_Sunburst','Sunburst flowers','flower',lambda b:flowers(b,['e59b28','ffce50'],['875435','b87939'],8)),
('Flower_Lavender','Lavender flowers','flower',lambda b:flowers(b,['8d69c9','d1a7f0'],['f2cc55','fff0a4'],5)),
('Flower_Azure','Azure flowers','flower',lambda b:flowers(b,['2d92bd','7ddcf3'],['e3c14c','fff3a1'],5)),
('Plant_Fern','Fern','plant',fern),
('Plant_Broadleaf','Broadleaf plant','plant',broadleaf),
('Plant_Grass_Tuft','Grass tuft','plant',grass),
('Plant_Hanging_Vine','Hanging vine','plant',vine)]
records=[];objs=[]
for i,(name,label,cat,fn) in enumerate(spec):
 b=Builder(2026+i);fn(b);o=b.build(name);objs.append(o)
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 path=OUT+'/assets/'+name+'.glb'
 bpy.ops.export_scene.gltf(filepath=path,export_format='GLB',use_selection=True,export_animations=False,export_materials='EXPORT')
 with open(path,'rb') as f:f.read(12);q,_=struct.unpack('<II',f.read(8));g=json.loads(f.read(q))
 pr=g['meshes'][0]['primitives'];assert len(pr)==1 and 'COLOR_0' in pr[0]['attributes']
 tri=g['accessors'][pr[0]['indices']]['count']//3;assert tri==len(o.data.loop_triangles)
 records.append({'name':name,'label':label,'category':cat,'triangles':tri,'bytes':os.path.getsize(path),'draw_primitives':1,'dimensions_blender_m':[round(x,3) for x in o.dimensions],'anchor':'top center' if name.endswith('Vine') else 'ground center','collision':'optional simple trunk capsule' if cat=='tree' else 'none','wind':'anchor at top, bend lower portion' if name.endswith('Vine') else 'height-based amplitude with base fixed'})
 o.hide_render=True;o.hide_set(True);print('ASSET',name,tri,flush=True)
S.render.engine='BLENDER_WORKBENCH';S.render.resolution_x=520;S.render.resolution_y=460;S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
sh=S.display.shading;sh.light='STUDIO';sh.color_type='VERTEX';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.curvature_ridge_factor=.75;sh.curvature_valley_factor=.75;sh.background_type='WORLD';S.world=bpy.data.worlds.new('Preview');S.world.color=(.07,.11,.14)
bpy.ops.object.camera_add();cam=bpy.context.object;S.camera=cam;cam.data.type='ORTHO'
for o,r in zip(objs,records):
 o.hide_render=False;o.hide_set(False)
 vs=[o.matrix_world@Vector(c) for c in o.bound_box];center=sum(vs,Vector())/8
 def frame(d,ratio,margin=1.12):
  cam.location=center+Vector(d).normalized()*8;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
  inv=cam.rotation_euler.to_matrix().transposed();co=[inv@(v-center) for v in vs];w=max(p.x for p in co)-min(p.x for p in co);h=max(p.y for p in co)-min(p.y for p in co);cam.data.ortho_scale=(max(w,h*ratio) if ratio>=1 else max(w/ratio,h))*margin
 S.render.resolution_x=520;S.render.resolution_y=460;S.render.film_transparent=False
 frame((3,-6,2.6),520/460);S.render.filepath=OUT+'/previews/'+o.name+'.png';bpy.ops.render.render(write_still=True)
 if r['category']=='tree':
  S.render.resolution_x=384;S.render.resolution_y=512;S.render.film_transparent=True
  frame((0,-6,0),384/512,1.08);S.render.filepath=OUT+'/billboards/'+o.name+'.png';bpy.ops.render.render(write_still=True)
  r['billboard']='billboards/'+o.name+'.png';r['billboard_plane_width_m']=round(cam.data.ortho_scale*384/512,4);r['billboard_plane_height_m']=round(cam.data.ortho_scale,4);r['billboard_center_z_m']=round(center.z,4)
 o.hide_render=True;o.hide_set(True)
bpy.data.objects.remove(cam,do_unlink=True)
for i,o in enumerate(objs):
 o.hide_set(False);o.hide_render=False;o.location=((i%5-2)*3.9,(2-i//5)*4.1,0)
 o.asset_mark()
 c=bpy.data.collections.new(o.name);S.collection.children.link(c)
 for old in list(o.users_collection):old.objects.unlink(o)
 c.objects.link(o)
bpy.ops.object.select_all(action='DESELECT')
S.render.engine='BLENDER_EEVEE_NEXT'
for screen in bpy.data.screens:
 for a in screen.areas:
  if a.type=='VIEW_3D':
   sp=a.spaces.active;sp.shading.type='SOLID';sp.shading.color_type='VERTEX';sp.region_3d.view_location=(0,2,0);sp.region_3d.view_distance=24;sp.region_3d.view_rotation=Vector((-.3,1,-.85)).to_track_quat('-Z','Y');sp.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/Lumora_Vegetation.blend')
json.dump(records,open(OUT+'/manifest.json','w'),indent=2)
