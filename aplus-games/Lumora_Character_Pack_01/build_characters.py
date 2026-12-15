import bpy, math, os, json, random
from mathutils import Vector, Quaternion
from math import sin,cos,pi
from pathlib import Path
ROOT=Path(__file__).parent
for d in ('assets','source','previews'): (ROOT/d).mkdir(exist_ok=True)
def rgba(h):
 h=h.lstrip('#')
 def lin(x): return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
 return tuple(lin(int(h[i:i+2],16)/255) for i in (0,2,4))+(1,)
def reset():
 bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name,em=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF'); at=m.node_tree.nodes.new('ShaderNodeVertexColor');at.layer_name='Color'
 m.node_tree.links.new(at.outputs['Color'],bs.inputs['Base Color']);bs.inputs['Roughness'].default_value=.73
 if em: m.node_tree.links.new(at.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=em
 return m
class Mesh:
 def __init__(self):self.v=[];self.f=[];self.c=[];self.w=[];self.mi=[]
 def vert(self,p,c,w):
  self.v.append(tuple(p));self.c.append(rgba(c) if isinstance(c,str) else c);self.w.append({w:1} if isinstance(w,str) else w);return len(self.v)-1
 def face(self,f,mat=0): self.f.append(f);self.mi.append(mat)
 def rings(self,rings,colors,weights,n=12,mat=0,axis=None):
  ids=[]
  for k,(p,rx,ry) in enumerate(rings):
   p=Vector(p); ux=Vector((1,0,0));uy=Vector((0,1,0))
   if axis is not None:
    dz=Vector(axis).normalized();ux=dz.cross(Vector((0,1,0)))
    if ux.length<.1:ux=dz.cross(Vector((1,0,0)))
    ux.normalize();uy=dz.cross(ux).normalized()
   c=colors[k] if isinstance(colors,list) else colors;w=weights[k] if isinstance(weights,list) else weights
   ids.append([self.vert(p+ux*rx*cos(2*pi*j/n)+uy*ry*sin(2*pi*j/n),c,w) for j in range(n)])
  for k in range(len(ids)-1):
   for j in range(n):self.face((ids[k][j],ids[k][(j+1)%n],ids[k+1][(j+1)%n],ids[k+1][j]),mat)
  self.face(tuple(reversed(ids[0])),mat);self.face(tuple(ids[-1]),mat)
 def ell(self,p,s,c,w,n=16,m=10,mat=0,rot=None):
  p=Vector(p);ids=[]
  for k in range(1,m):
   th=pi*k/m;row=[]
   for j in range(n):
    a=j*2*pi/n;q=Vector((s[0]*sin(th)*cos(a),s[1]*sin(th)*sin(a),-s[2]*cos(th)))
    if rot:q=rot@q
    row.append(self.vert(p+q,c,w))
   ids.append(row)
  bot=Vector((0,0,-s[2]));top=Vector((0,0,s[2]))
  if rot:bot=rot@bot;top=rot@top
  a=self.vert(p+bot,c,w);b=self.vert(p+top,c,w)
  for j in range(n):self.face((a,ids[0][(j+1)%n],ids[0][j]),mat);self.face((b,ids[-1][j],ids[-1][(j+1)%n]),mat)
  for k in range(len(ids)-1):
   for j in range(n):self.face((ids[k][j],ids[k][(j+1)%n],ids[k+1][(j+1)%n],ids[k+1][j]),mat)
 def tube(self,points,radii,c,w,n=10,mat=0):
  # parallel-ish rings perpendicular to local tangent
  ids=[]
  for k,p in enumerate(points):
   p=Vector(p);dz=(Vector(points[min(k+1,len(points)-1)])-Vector(points[max(k-1,0)])).normalized()
   ux=dz.cross(Vector((0,1,0)))
   if ux.length<.01:ux=dz.cross(Vector((1,0,0)))
   ux.normalize();uy=dz.cross(ux).normalized();rx,ry=(radii[k],radii[k]) if isinstance(radii[k],(float,int)) else radii[k]
   co=c[k] if isinstance(c,list) else c;we=w[k] if isinstance(w,list) else w
   ids.append([self.vert(p+ux*rx*cos(2*pi*j/n)+uy*ry*sin(2*pi*j/n),co,we) for j in range(n)])
  for k in range(len(ids)-1):
   for j in range(n):self.face((ids[k][j],ids[k][(j+1)%n],ids[k+1][(j+1)%n],ids[k+1][j]),mat)
  self.face(tuple(reversed(ids[0])),mat);self.face(tuple(ids[-1]),mat)
 def make(self,name,arm,mats):
  me=bpy.data.meshes.new(name+'_Mesh');me.from_pydata(self.v,[],self.f);me.update()
  ob=bpy.data.objects.new(name+'_Skin',me);bpy.context.collection.objects.link(ob)
  for mat in mats:me.materials.append(mat)
  col=me.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
  for i,c in enumerate(self.c):col.data[i].color=c
  for p,mi in zip(me.polygons,self.mi):p.use_smooth=True;p.material_index=mi
  groups={b.name:ob.vertex_groups.new(name=b.name) for b in arm.data.bones}
  for i,w in enumerate(self.w):
   for b,val in w.items():groups[b].add([i],val,'REPLACE')
  mod=ob.modifiers.new('Skin','ARMATURE');mod.object=arm
  ob.parent=arm
  return ob
def rig(name,bones):
 data=bpy.data.armatures.new(name+'_Skeleton');arm=bpy.data.objects.new(name+'_Rig',data);bpy.context.collection.objects.link(arm);bpy.context.view_layer.objects.active=arm;arm.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
 for nm,h,t,parent in bones:
  b=data.edit_bones.new(nm);b.head=h;b.tail=t
  if parent:b.parent=data.edit_bones[parent]
 bpy.ops.object.mode_set(mode='OBJECT');arm.show_in_front=True
 return arm
def mix(a,b,x):return {a:1-x,b:x}
def animate(arm,name,duration,fn,fps=30,steps=16):
 act=bpy.data.actions.new(name);arm.animation_data_create();arm.animation_data.action=act
 frames=round(duration*fps)
 for i in range(steps+1):
  t=i/steps
  for b in arm.pose.bones:
   b.rotation_mode='QUATERNION';b.rotation_quaternion=Quaternion();b.location=(0,0,0)
  fn(arm,t)
  f=round(t*frames)+1
  for b in arm.pose.bones:
   b.keyframe_insert(data_path='rotation_quaternion',frame=f,group=b.name)
   if b.name=='root':b.keyframe_insert(data_path='location',frame=f,group=b.name)
 arm.animation_data.action=None
 tr=arm.animation_data.nla_tracks.new();tr.name=name;tr.strips.new(name,1,act);tr.mute=True
 return act
def turn(arm,n,axis,angle):
 b=arm.pose.bones.get(n)
 if b:
  # rotate in rest armature coordinate axis, converted to bone local
  v=b.bone.matrix_local.to_3x3().inverted()@Vector(axis)
  b.rotation_quaternion=Quaternion(v,angle)
def offset(arm,z):
 b=arm.pose.bones['root'];b.location=b.bone.matrix_local.to_3x3().inverted()@Vector((0,0,z))
X=(1,0,0);Y=(0,1,0);Z=(0,0,1)
def human(name,p):
 s=p['height']/1.85
 def P(q):return tuple(v*s for v in q)
 m=Mesh()
 # transform geometry through final scale; build rest skeleton in same base coordinates
 bones=[('root',(0,0,0),(0,0,.2),None),('hips',(0,0,.69),(0,0,.9),'root'),('spine',(0,0,.9),(0,0,1.22),'hips'),('head',(0,0,1.31),(0,0,1.72),'spine')]
 for sign,S in [(-1,'L'),(1,'R')]:
  bones.extend([(f'upper_arm.{S}',(sign*.24,0,1.23),(sign*.37,0,.96),'spine'),(f'forearm.{S}',(sign*.37,0,.96),(sign*.40,-.015,.73),f'upper_arm.{S}'),(f'hand.{S}',(sign*.40,-.015,.73),(sign*.40,-.035,.64),f'forearm.{S}'),(f'thigh.{S}',(sign*.115,0,.72),(sign*.13,0,.42),'hips'),(f'shin.{S}',(sign*.13,0,.42),(sign*.14,0,.12),f'thigh.{S}'),(f'foot.{S}',(sign*.14,0,.12),(sign*.14,-.19,.09),f'shin.{S}')])
 skin=p['skin'];hair=p['hair'];shirt=p['shirt'];trim=p['trim'];pants=p['pants'];boot=p['boot']
 # torso rounded tunic, neck and fitted trousers
 m.rings([((0,0,z),rx,ry) for z,rx,ry in [( .66,.225,.14),(.72,.24,.155),(.82,.218,.145),(.94,.21,.142),(1.1,.255,.157),(1.21,.269,.147),(1.27,.205,.112),(1.29,.115,.095)]],shirt,['hips','hips',mix('hips','spine',.45),'spine','spine','spine','spine','spine'],16)
 m.ell((0,0,1.30),(.102,.092,.13),skin,'spine',14,8)
 m.rings([((0,0,z),rx,ry) for z,rx,ry in [(.84,.227,.156),(.88,.228,.158),(.91,.224,.154)]],trim,'hips',16)
 # belt clasp
 m.ell((0,-.160,.875),(.058,.018,.04),'b79a59','hips',10,6)
 for sg,S in [(-1,'L'),(1,'R')]:
  a=f'upper_arm.{S}';b=f'forearm.{S}';h=f'hand.{S}';th=f'thigh.{S}';sh=f'shin.{S}';ft=f'foot.{S}'
  m.tube([(sg*.172,0,1.225),(sg*.237,0,1.224),(sg*.29,0,1.17),(sg*.34,0,1.04),(sg*.37,0,.96),(sg*.385,-.01,.85),(sg*.40,-.015,.76)],[(.075,.075),(.099,.10),(.109,.104),(.093,.09),(.08,.078),(.079,.073),(.069,.065)],[shirt,shirt,shirt,shirt,shirt,shirt,trim],[mix('spine',a,.35),a,a,a,mix(a,b,.5),b,b],12)
  m.ell((sg*.40,-.019,.685),(.069,.059,.105),skin,h,12,8)
  m.ell((sg*.36,-.058,.71),(.035,.035,.056),skin,h,10,6)
  m.tube([(sg*.112,0,.75),(sg*.118,0,.65),(sg*.127,0,.50),(sg*.13,0,.42),(sg*.136,0,.30),(sg*.14,0,.16)],[(.115,.118),(.111,.111),(.091,.087),(.085,.082),(.076,.076),(.078,.074)],pants,[th,th,th,mix(th,sh,.5),sh,sh],12)
  m.ell((sg*.14,-.057,.125),(.099,.159,.115),boot,ft,14,8)
  m.ell((sg*.14,-.065,.048),(.104,.164,.039),'443a34',ft,14,6)
  m.rings([((sg*.14,0,z),rx,ry) for z,rx,ry in [(.16,.079,.075),(.20,.084,.081),(.23,.083,.079)]],boot,sh,12)
 # face silhouette 
 m.rings([((0,y,z),rx,ry) for z,y,rx,ry in [(1.35,-.008,.105,.108),(1.39,-.015,.165,.137),(1.48,-.008,.205,.173),(1.60,0,.218,.179),(1.70,.012,.208,.174),(1.79,.018,.166,.141),(1.83,.024,.084,.079),(1.84,.024,.005,.005)]],skin,'head',24)
 for sg in [-1,1]:
  m.ell((sg*.212,.006,1.565),(.048,.068,.078),skin,'head',12,8)
  m.ell((sg*.234,-.032,1.565),(.018,.027,.043),p['blush'],'head',10,6)
  # eye whites, iris, pupil, small catchlight 
  m.ell((sg*.088,-.157,1.615),(.065,.035,.069),'ede4d2','head',16,10)
  m.ell((sg*.083,-.188,1.613),(.039,.017,.049),p.get('eye','6e8171'),'head',14,8)
  m.ell((sg*.083,-.203,1.612),(.024,.009,.034),'242729','head',12,8)
  m.ell((sg*.083-.010,-.211,1.630),(.009,.004,.011),'fff7e1','head',8,6)
  m.tube([(sg*.04,-.177,1.697),(sg*.084,-.181,1.707),(sg*.137,-.170,1.695)],[.010,.014,.008],hair,'head',8)
 m.ell((0,-.174,1.552),(.047,.055,.043),skin,'head',14,8)
 m.tube([(-.053,-.154,1.473),(-.028,-.171,1.464),(0,-.175,1.460),(.028,-.171,1.464),(.053,-.154,1.473)],[.004,.006,.006,.006,.004],'774b43','head',8)
 # hair cap shaped away from face, plus locks
 m.rings([((0,.05,1.66),.213,.156),((0,.036,1.735),.223,.18),((0,.02,1.81),.19,.166),((0,.025,1.865),.113,.11),((0,.025,1.882),.005,.005)],hair,'head',24)
 for sg in [-1,1]:
  m.ell((sg*.189,.045,1.65),(.050,.137,.129),hair,'head',12,8)
 if name=='Tavi':
  for j in range(4):
   xx=-.14+j*.073
   m.tube([(xx,.01,1.805),(xx-.015,-.092,1.855+(.02*(3-j))),(xx+.044,-.158,1.787),(xx+.071,-.165,1.737)],[(.060,.065),(.067,.058),(.047,.037),(.006,.009)],hair,'head',12)
 elif name=='Elder_Rowan':
  for j in range(3):
   xx=-.14+j*.092
   m.ell((xx,-.115,1.792),(.101,.055,.069),hair,'head',16,9,rot=Quaternion(Y,.36))
 else:
  # center/side part with long tapered swept sections 
  for sg in [-1,1]:
   m.tube([(sg*.025,-.018,1.85),(sg*.09,-.102,1.81),(sg*.165,-.137,1.73),(sg*.19,-.10,1.66)],[(.071,.066),(.078,.06),(.052,.043),(.010,.012)],hair,'head',14)
   m.tube([(sg*.045,.02,1.844),(sg*.143,.018,1.805),(sg*.20,-.008,1.718),(sg*.202,.018,1.65)],[(.061,.064),(.065,.061),(.046,.04),(.008,.008)],hair,'head',12)
 # clothing and silhouette specifics
 if name=='Elder_Rowan':
  # silver beard with tapered flowing lobes and mustache, moss cloak collar, staff not included
  m.rings([((0,-.07,1.27),.009,.010),((0,-.099,1.30),.059,.068),((0,-.123,1.36),.113,.080),((0,-.118,1.43),.143,.076),((0,-.094,1.48),.149,.064)],hair,'head',20)
  for sg in [-1,1]:
   m.tube([(sg*.130,-.092,1.475),(sg*.115,-.152,1.421),(sg*.075,-.165,1.367),(sg*.03,-.137,1.308)],[.021,.024,.018,.003],'c2bfb3','head',10)
  for sg in [-1,1]:m.ell((sg*.054,-.164,1.516),(.065,.040,.027),hair,'head',12,7,rot=Quaternion(Y,sg*.24))
  m.rings([((0,0,z),rx,ry) for z,rx,ry in [(1.08,.28,.17),(1.2,.29,.173),(1.27,.18,.13),(1.31,.12,.105)]],'7b7860','spine',16)
  m.ell((0,-.173,1.16),(.043,.019,.049),'b8a465','spine',12,8)
 elif name=='Mara':
  for sg in [-1,1]:
   m.tube([(sg*.13,-.135,1.20),(sg*.15,-.152,1.07),(sg*.14,-.16,.92)],[.028,.03,.03],'6e4634','spine',8)
  m.rings([((0,-.025,z),rx,ry) for z,rx,ry in [(.67,.237,.145),(.76,.233,.146),(.85,.223,.142),(.93,.215,.145),(1.02,.18,.136)]],'a47750',['hips','hips','hips','spine','spine'],16)
  m.ell((.075,-.174,.82),(.096,.033,.075),'79523a','hips',12,8)
  m.ell((0,.175,1.73),(.108,.11,.112),hair,'head',14,10);m.ell((0,.20,1.72),(.049,.046,.049),'ac8062','head',10,6)
 elif name=='Nima':
  m.rings([((0,0,z),rx,ry) for z,rx,ry in [(1.18,.275,.17),(1.25,.255,.155),(1.30,.118,.105)]],'c8a473','spine',16)
  m.ell((.08,-.175,1.17),(.055,.013,.04),'d3c998','spine',12,8)
  for sg in [-1,1]:
   m.tube([(sg*.18,.07,1.66),(sg*.207,.02,1.52),(sg*.205,-.015,1.40),(sg*.187,-.04,1.28)],[.056,.052,.042,.025],hair,'head',10)
  m.rings([((0,0,z),rx,ry) for z,rx,ry in [(.56,.259,.174),(.67,.251,.16),(.82,.228,.15),(.88,.21,.145)]],'807b57',['hips','hips','hips','hips'],18)
  m.ell((.24,-.005,1.76),(.042,.024,.043),'aebd83','head',10,6)
 else:
  # messenger scarf, satchel
  m.rings([((0,0,z),rx,ry) for z,rx,ry in [(1.235,.16,.12),(1.275,.14,.115),(1.315,.12,.103)]],'a56d48','spine',16)
  m.tube([(-.15,-.146,1.22),(-.03,-.164,1.08),(.12,-.16,.95),(.21,-.10,.83)],[.029,.03,.03,.03],'826041','spine',8)
  m.ell((.21,-.035,.83),(.108,.096,.124),'ae8050','hips',14,8)
 # scale before skin
 m.v=[P(v) for v in m.v];bones=[(n,P(h),P(t),pa) for n,h,t,pa in bones]
 arm=rig(name,bones);ob=m.make(name,arm,[material(name+'_VertexPBR')])
 def idle(a,t):
  q=sin(2*pi*t);turn(a,'spine',Y,.017*q);turn(a,'head',Y,.035*sin(2*pi*t+.6));turn(a,'upper_arm.L',Y,.035*q);turn(a,'upper_arm.R',Y,-.035*q);offset(a,.006*s*(1-cos(2*pi*t)))
 def walk(a,t):
  q=sin(2*pi*t);turn(a,'thigh.L',X,.47*q);turn(a,'thigh.R',X,-.47*q)
  for S,sg in [('L',1),('R',-1)]:
   turn(a,'shin.'+S,X,-.55*max(0,-q*sg));turn(a,'upper_arm.'+S,X,-.32*q*sg);turn(a,'forearm.'+S,X,-.10-.13*max(0,q*sg))
  turn(a,'spine',Z,.055*q);offset(a,.023*s*(1-cos(4*pi*t)))
 def talk(a,t):
  q=sin(pi*t)**2;turn(a,'head',X,.075*sin(4*pi*t)*q);turn(a,'upper_arm.R',X,-.45*q);turn(a,'forearm.R',X,-.75*q);turn(a,'upper_arm.L',Y,-.17*q);turn(a,'spine',Z,.10*q*sin(2*pi*t))
 def wave(a,t):
  q=sin(pi*t)**2;turn(a,'upper_arm.R',Y,-1.12*q);turn(a,'forearm.R',Y,-1.05*q);turn(a,'hand.R',X,.45*sin(8*pi*t)*q);turn(a,'head',Y,-.10*q)
 def interact(a,t):
  q=sin(pi*t)**2;turn(a,'spine',X,.23*q);turn(a,'head',X,.18*q);turn(a,'upper_arm.R',X,-.85*q);turn(a,'forearm.R',X,-.38*q);turn(a,'thigh.L',X,.10*q)
 for n,du,fn in [('Idle',3,idle),('Walk',1.0,walk),('Talk',2.6,talk),('Wave',2.1,wave),('Interact',1.7,interact)]:animate(arm,n,du,fn)
 return arm,ob
def fox():
 name='Ember';m=Mesh()
 orange='ba6836';gold='d28e4b';cream='ebd4aa';dark='574537'
 bones=[('root',(0,0,0),(0,0,.15),None),('body',(0,.18,.38),(0,-.20,.42),'root'),('head',(0,-.22,.44),(0,-.48,.59),'body'),('ear.L',(-.10,-.38,.64),(-.15,-.37,.83),'head'),('ear.R',(.10,-.38,.64),(.15,-.37,.83),'head'),('tail1',(0,.30,.39),(0,.54,.44),'body'),('tail2',(0,.54,.44),(0,.79,.47),'tail1'),('tail3',(0,.79,.47),(0,1.02,.43),'tail2')]
 for sg,S in [(-1,'L'),(1,'R')]:
  for kind,y in [('front',-.195),('back',.22)]:
   a=f'{kind}_upper.{S}';b=f'{kind}_lower.{S}';f=f'{kind}_paw.{S}';x=sg*.112
   knee=(x,y+(.04 if kind=='front' else -.06),.18)
   bones.extend([(a,(x,y,.38),knee,'body'),(b,knee,(x,y+.01,.06),a),(f,(x,y+.01,.06),(x,y-.08,.04),b)])
   m.tube([(x,y,.40),(x,y,.32),knee,(x,y+.01,.09)],[(.074,.084),(.066,.071),(.045,.052),(.036,.038)],[orange,orange,dark,dark],[a,a,mix(a,b,.5),b],12)
   m.ell((x,y-.026,.055),(.052,.080,.05),dark,f,12,8)
 m.ell((0,.035,.36),(.178,.348,.191),orange,'body',24,14)
 m.ell((0,-.10,.295),(.131,.223,.119),cream,'body',16,10)
 m.ell((0,-.233,.393),(.157,.137,.193),gold,'body',18,12)
 m.ell((0,-.267,.34),(.124,.101,.139),cream,'body',16,10)
 m.ell((0,-.36,.55),(.176,.177,.162),orange,'head',24,14)
 for sg,S in [(-1,'L'),(1,'R')]:
  m.ell((sg*.092,-.44,.485),(.109,.115,.087),cream,'head',16,10)
  m.ell((sg*.105,-.492,.595),(.046,.026,.048),'eddfbf','head',14,9,rot=Quaternion(Z,-sg*.32))
  m.ell((sg*.106,-.514,.594),(.033,.012,.038),'74543b','head',12,8)
  m.ell((sg*.106,-.523,.594),(.020,.007,.029),'222728','head',12,8)
  m.ell((sg*.106-.008,-.529,.61),(.008,.004,.009),'fff8ea','head',8,5)
  ear=f'ear.{S}';m.tube([(sg*.10,-.348,.63),(sg*.126,-.348,.718),(sg*.144,-.341,.798),(sg*.151,-.34,.84)],[(.092,.055),(.069,.045),(.032,.023),(.002,.002)],[orange,orange,dark,dark],[ear]*4,12)
  m.ell((sg*.135,-.388,.734),(.047,.016,.068),'b8786a',ear,12,8,rot=Quaternion(Y,sg*.24))
 # wedge-like snout and nose
 m.tube([(0,-.43,.52),(0,-.51,.485),(0,-.59,.477)],[(.106,.08),(.084,.062),(.043,.043)],[cream,cream,cream],'head',16)
 m.ell((0,-.593,.49),(.054,.031,.032),'33302e','head',14,8)
 m.tube([(0,-.55,.438),(0,-.575,.445),(0,-.597,.46)],[.004,.006,.004],'63463b','head',8)
 pts=[(0,.29,.39),(0,.39,.42),(0,.52,.44),(.025,.65,.47),(.05,.78,.48),(.067,.89,.46),(.08,1.01,.425),(.08,1.045,.42)]
 m.tube(pts,[.046,.077,.104,.13,.123,.089,.042,.005],[orange,orange,orange,gold,gold,cream,cream,cream],['tail1','tail1',mix('tail1','tail2',.5),'tail2',mix('tail2','tail3',.5),'tail3','tail3','tail3'],16)
 arm=rig(name,bones);ob=m.make(name,arm,[material('Ember_Fur')])
 def idle(a,t):
  turn(a,'head',Y,.06*sin(2*pi*t));turn(a,'tail1',Z,.18*sin(2*pi*t));turn(a,'tail2',Z,.20*sin(2*pi*t-.7));turn(a,'ear.L',Y,.065*sin(4*pi*t))
 def gait(a,t,fast=False):
  for kind in ['front','back']:
   for S,sg in [('L',1),('R',-1)]:
    q=sin(2*pi*t+(0 if sg==1 else pi)+(pi if kind=='back' else 0))
    turn(a,f'{kind}_upper.{S}',X,(.60 if fast else .34)*q);turn(a,f'{kind}_lower.{S}',X,-(.72 if fast else .42)*max(0,-q))
  offset(a,(.04 if fast else .012)*(1-cos(4*pi*t)));turn(a,'tail1',Z,.15*sin(2*pi*t));turn(a,'head',X,.05*cos(4*pi*t))
 def curious(a,t):
  q=sin(pi*t)**2;turn(a,'head',Y,.28*q);turn(a,'ear.R',Y,-.18*q);turn(a,'tail1',Z,.25*q)
 def scared(a,t):
  q=sin(pi*t)**2;offset(a,-.065*q);turn(a,'head',X,.20*q);turn(a,'ear.L',X,-.35*q);turn(a,'ear.R',X,-.35*q);turn(a,'tail1',X,-.30*q)
  for k in ['front','back']:
   for s in ['L','R']:turn(a,f'{k}_upper.{s}',X,.32*q);turn(a,f'{k}_lower.{s}',X,-.48*q)
 def happy(a,t):
  q=sin(pi*t)**2;turn(a,'tail1',Z,.45*q*sin(10*pi*t));turn(a,'tail2',Z,.4*q*sin(10*pi*t-.5));turn(a,'head',X,-.12*q)
 for n,d,fn in [('Idle',3,idle),('Walk',1.1,lambda a,t:gait(a,t)),('Run',.65,lambda a,t:gait(a,t,True)),('Curious',2,curious),('Scared',2,scared),('Happy',2,happy)]:animate(arm,n,d,fn)
 return arm,ob

def lumi():
 name='Lumi';m=Mesh()
 bones=[('root',(0,0,0),(0,0,.1),None),('body',(0,0,.15),(0,0,.33),'root'),('crest',(0,.03,.38),(0,.10,.53),'body'),('tail1',(0,.04,.14),(0,.05,.075),'body'),('tail2',(0,.05,.075),(0,.085,-.01),'tail1'),('fin.L',(-.13,0,.24),(-.26,.02,.30),'body'),('fin.R',(.13,0,.24),(.26,.02,.30),'body')]
 m.rings([((0,y,z),rx,ry) for z,y,rx,ry in [(.08,.036,.015,.015),(.13,.02,.085,.074),(.19,0,.14,.113),(.27,0,.162,.124),(.34,.007,.151,.113),(.40,.025,.105,.085),(.438,.046,.013,.017)]],['559db1','72c7cc','93e2df','b0f1e9','b0e4e8','8cc7ea','83c4eb'],'body',24,1)
 m.tube([(0,.035,.38),(0,.058,.445),(.025,.083,.498),(.052,.107,.531)],[(.075,.06),(.066,.052),(.039,.032),(.002,.002)],['8cc7ea','90ddf3','a1e0f1','e1f6e7'],'crest',16,1)
 m.tube([(0,.028,.15),(0,.045,.092),(.01,.065,.035),(.025,.095,-.012)],[(.055,.043),(.046,.036),(.029,.027),(.002,.002)],['74c0ce','69a5c6','85b9df','bce8e7'],['tail1','tail1',mix('tail1','tail2',.65),'tail2'],16,1)
 for sg,S in [(-1,'L'),(1,'R')]:
  m.tube([(sg*.115,.01,.245),(sg*.18,.025,.257),(sg*.228,.042,.286),(sg*.267,.053,.328)],[(.053,.041),(.05,.035),(.035,.024),(.002,.002)],['72c7cc','87d9e5','9de3ef','d3f4eb'],f'fin.{S}',12,1)
  m.ell((sg*.062,-.113,.278),(.041,.019,.052),'173843','body',16,10)
  m.ell((sg*.061-.011,-.129,.296),(.011,.006,.015),'e7fcf4','body',10,8,1)
 m.tube([(-.024,-.122,.22),(0,-.13,.214),(.024,-.122,.22)],[.003,.005,.003],'386d7b','body',8)
 # forehead magical teardrop crest
 m.ell((0,-.103,.36),(.018,.01,.028),'e7fff0','body',12,8,1)
 arm=rig(name,bones);ob=m.make(name,arm,[material('Lumi_Face'),material('Lumi_Glow',.75)])
 def hover(a,t):
  offset(a,.045*sin(2*pi*t));turn(a,'tail1',Y,.16*sin(2*pi*t-.6));turn(a,'tail2',Y,.22*sin(2*pi*t-1));turn(a,'fin.L',Y,.16*sin(2*pi*t));turn(a,'fin.R',Y,-.16*sin(2*pi*t))
 def fly(a,t):
  hover(a,t);turn(a,'body',X,-.28);turn(a,'fin.L',Y,.24*sin(4*pi*t));turn(a,'fin.R',Y,-.24*sin(4*pi*t))
 def talk(a,t):
  hover(a,t);q=sin(pi*t)**2;turn(a,'body',Y,.17*sin(4*pi*t)*q);turn(a,'crest',Y,.25*sin(4*pi*t)*q)
 def sparkle(a,t):
  hover(a,t);q=sin(pi*t)**2;turn(a,'body',Z,.55*sin(2*pi*t)*q);offset(a,.16*q)
 for n,d,fn in [('Hover',2,hover),('Fly',1.1,fly),('Talk',2.4,talk),('Excited',1.6,sparkle)]:animate(arm,n,d,fn)
 return arm,ob

def export(name,arm,ob):
 # Enable all NLA tracks for per-track export; action tracks overlap but exporter isolates them.
 for tr in arm.animation_data.nla_tracks:tr.mute=False
 bpy.ops.object.select_all(action='DESELECT');arm.select_set(True);ob.select_set(True);bpy.context.view_layer.objects.active=arm
 scene=bpy.context.scene;scene.render.fps=30;scene.frame_start=1;scene.frame_end=91
 bpy.ops.export_scene.gltf(filepath=str(ROOT/'assets'/f'{name}.glb'),export_format='GLB',use_selection=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_vertex_color='MATERIAL',export_animations=True,export_yup=True)
 # preserve tracks but only show first clip on source timeline
 for i,tr in enumerate(arm.animation_data.nla_tracks):tr.mute=i!=0
 scene.frame_set(1)
 bpy.context.preferences.filepaths.save_version=0;bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'source'/f'{name}.blend'))
 # render rest pose preview, no shadows from floor mesh
 for tr in arm.animation_data.nla_tracks:tr.mute=True
 for b in arm.pose.bones:b.rotation_quaternion=Quaternion();b.location=(0,0,0)
 bpy.context.view_layer.update()
 verts=[ob.matrix_world@Vector(v.co) for v in ob.data.vertices]
 lo=Vector(tuple(min(v[i] for v in verts) for i in range(3)));hi=Vector(tuple(max(v[i] for v in verts) for i in range(3)));cent=(lo+hi)/2;dims=hi-lo
 bpy.ops.object.camera_add(location=cent+Vector((4.6,-6,1.6) if name=='Ember' else (2.3,-6,1.4))*max(dims))
 cam=bpy.context.object;cam.rotation_euler=(cent-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=max(dims.z*1.25,dims.y*1.25,dims.x*1.5);scene.camera=cam
 scene.render.engine='BLENDER_WORKBENCH';sh=scene.display.shading;sh.light='STUDIO';sh.studiolight_rotate_z=.25;sh.color_type='VERTEX';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.curvature_ridge_factor=1.15;sh.curvature_valley_factor=.45;sh.show_specular_highlight=True;sh.background_type='WORLD';scene.world=bpy.data.worlds.new('Preview World');scene.world.color=(.09,.13,.15)
 scene.render.resolution_x=640;scene.render.resolution_y=640;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.filepath=str(ROOT/'previews'/f'{name}.png');bpy.ops.render.render(write_still=True)
 print('COMPLETE',name,flush=True)
profiles={
'Elder_Rowan':dict(height=1.72,skin='c69c80',blush='b98273',hair='d0cabc',shirt='535d52',trim='786854',pants='595450',boot='58483a',eye='657d80'),
'Mara':dict(height=1.74,skin='b9825c',blush='a76b58',hair='54382d',shirt='657e72',trim='83573f',pants='554d47',boot='634837',eye='80634b'),
'Tavi':dict(height=1.36,skin='e1b18a',blush='cb8a77',hair='514638',shirt='577b8b',trim='a17649',pants='61665a',boot='644d3c',eye='667e6f'),
'Nima':dict(height=1.66,skin='9d6c4f',blush='a76b59',hair='3f3933',shirt='6b8362',trim='a8946e',pants='5a5c49',boot='594b37',eye='735a47')}
for name in ['Lumi','Elder_Rowan','Mara','Tavi','Nima','Ember']:
 reset()
 arm,ob=lumi() if name=='Lumi' else fox() if name=='Ember' else human(name,profiles[name])
 export(name,arm,ob)
