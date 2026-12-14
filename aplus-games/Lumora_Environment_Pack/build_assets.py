import bpy, math, random, os, json
from mathutils import Vector
from math import sin,cos,pi
OUT=os.path.dirname(os.path.abspath(__file__))
os.makedirs(f'{OUT}/assets',exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
random.seed(22)
def srgb(v):return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def col(h):
 h=h.lstrip('#');return tuple(srgb(int(h[i:i+2],16)/255) for i in (0,2,4))+(1,)
pal={
 'grass':['87b847','9bc74a','a9d155','91bf48','79ac3b'],
 'edge':['60983b','72aa3e','7eb644'],
 'earth':['b68a57','c49a68','a9794d'],
 'stone':['84736d','9b8981','ae9990','776661','c0a99b'],
 'deep':['6d5e64','806d72','947b7c'],
 'wood':['b9783f','ca8e4e','d7a15e','a96c3c'],
 'bark':['8b573b','a36a45','ba8051'],
 'leaf':['e5a343','efbd59','f4cc6a','d48c35','e9b34b'],
 'bush':['529753','6dbb60','7fca69','448447'],
 'rope':['e5cc9c','c8ae7c'],
 'gold':['f8be36','ffda65','c98a16','ffe9a3'],
 'portal':['72dddc','adfff2','3da6be'],
 'flower':['fff1a5','f9c15a','fff9e8']}
mat_cache={}
def mcolor(h,kind='base'):
 key=(h,kind)
 if key in mat_cache:return mat_cache[key]
 m=bpy.data.materials.new(h+'_'+kind);m.diffuse_color=col(h);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=col(h)
 if kind=='metal':p.inputs['Metallic'].default_value=.55;p.inputs['Roughness'].default_value=.32
 elif kind=='glow':p.inputs['Emission Color'].default_value=col(h);p.inputs['Emission Strength'].default_value=1.6
 else:p.inputs['Roughness'].default_value=.86
 mat_cache[key]=m;return m
def mat(group,i=None,kind='base'):return mcolor(random.choice(pal[group]) if i is None else pal[group][i%len(pal[group])],kind)
def assign(o,m):o.data.materials.append(m);return o
def mesh(name,vs,fs,ms,inds=None):
 d=bpy.data.meshes.new(name);d.from_pydata(vs,[],fs);d.update();o=bpy.data.objects.new(name,d);scene.collection.objects.link(o)
 for m in ms:d.materials.append(m)
 if inds is not None:
  for p,i in zip(d.polygons,inds):p.material_index=i
 return o
def ico(name,loc,scale,group,sub=1,seed=None):
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,location=loc);o=bpy.context.object;o.name=name;o.scale=scale
 for h in pal[group]:o.data.materials.append(mcolor(h))
 for p in o.data.polygons:p.material_index=random.choices(range(len(pal[group])),weights=[5]+[1]*(len(pal[group])-1))[0]
 return o
def box(name,loc,scale,m,bevel=0,rot=(0,0,0)):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=scale;o.rotation_euler=rot
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);assign(o,m)
 if bevel:
  mod=o.modifiers.new('Rounded edges','BEVEL');mod.width=bevel;mod.segments=1;mod.affect='EDGES';bpy.ops.object.modifier_apply(modifier=mod.name)
 return o
def rod(name,a,b,r1,r2,m,n=7):
 a,b=Vector(a),Vector(b);d=b-a
 bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r1,radius2=r2,depth=d.length,location=(a+b)/2);o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();assign(o,m)
 return o
def disk(name,rad,depth,loc,m,n=32):
 return rod(name,(loc[0],loc[1]-depth/2,loc[2]),(loc[0],loc[1]+depth/2,loc[2]),rad,rad,m,n)
def torus(name,loc,r,minor,m,axis='Y',majorseg=32,minorseg=6):
 bpy.ops.mesh.primitive_torus_add(major_segments=majorseg,minor_segments=minorseg,location=loc,major_radius=r,minor_radius=minor,rotation=(pi/2,0,0) if axis=='Y' else (0,0,0));o=bpy.context.object;o.name=name;assign(o,m);return o
def tuft(x,y,z,s=1):
 vs=[];fs=[]
 for a in (0,2.1,4.2):
  dx,dy=cos(a),sin(a);k=len(vs)
  vs.extend([(x-.035*s*dy,y+.035*s*dx,z),(x+.035*s*dy,y-.035*s*dx,z),(x+.08*s*dx,y+.08*s*dy,z+.17*s)])
  fs.append((k,k+1,k+2));fs.append((k+2,k+1,k))
 return mesh('Grass blades',vs,fs,[mat('grass',2)])
def island(rx,ry,h,n,seed):
 rng=random.Random(seed)
 angles=[i*2*pi/n for i in range(n)];rad=[rng.uniform(.88,1.08) for _ in angles]
 # ring at bottom, cliff taper, middle, edge & grass rim
 rings=[(.18,0),(.48,h*.15),(.77,h*.47),(.96,h*.82),(1,h*.94),(.97,h)]
 vs=[]
 for k,(r,z) in enumerate(rings):
  for i,a in enumerate(angles):
   dz=0 if k==5 else rng.uniform(-.045,.045)*h
   vs.append((r*rad[i]*rx*cos(a),r*rad[i]*ry*sin(a),max(0,z+dz)))
 fs=[];mi=[];ms=[mcolor(x) for group in ('deep','stone','earth','edge','grass') for x in pal[group]]
 def choose(group):return {'deep':0,'stone':3,'earth':8,'edge':11,'grass':14}[group]+rng.randrange(len(pal[group]))
 fs.append(tuple(reversed(range(n))));mi.append(choose('deep'))
 for k in range(len(rings)-1):
  for i in range(n):
   j=(i+1)%n;a=k*n+i;b=k*n+j;c=(k+1)*n+j;d=(k+1)*n+i
   group=['deep','stone','stone','earth','edge'][k]
   fs.extend([(a,b,d),(b,c,d)]);mi.extend([choose(group),choose(group)])
 # inner top ring & central point, mostly flat patchy surface
 for i,a in enumerate(angles):vs.append((rx*.52*cos(a),ry*.52*sin(a),h))
 center=len(vs);vs.append((0,0,h))
 for i in range(n):
  j=(i+1)%n;a=5*n+i;b=5*n+j;c=6*n+j;d=6*n+i
  fs.extend([(a,b,d),(b,c,d),(d,c,center)]);mi.extend([choose('grass') for _ in range(3)])
 mesh('Layered grass terrain',vs,fs,ms,mi)
 # little rock facets/grass tufts around edge only, not center
 for i in range(max(4,n//2)):
  a=rng.uniform(0,2*pi);r=rng.uniform(.66,.85)
  tuft(rx*r*cos(a),ry*r*sin(a),h,.65+rng.random()*.7)
 for i in range(max(2,n//6)):
  a=rng.uniform(0,2*pi);r=.78
  ico('Pebble',(rx*r*cos(a),ry*r*sin(a),h+.035),(.13,.11,.09),'stone')
def ramp():
 # 2m wide, 3m long, rises 0.1 to 1.4; grass solid top, stone sides
 v=[(-1,-1.5,0),(1,-1.5,0),(1,1.5,0),(-1,1.5,0),(-1,-1.5,.12),(1,-1.5,.12),(1,1.5,1.4),(-1,1.5,1.4)]
 mesh('Ramp terrain',v,[(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],[mat('stone',1),mat('earth',1),mat('grass',2)],[0,1,0,0,0,2])
 for x in (-.93,.93):
  rod('Grassy rim',(x,-1.5,.12),(x,1.5,1.4),.035,.035,mat('edge',0),5)
 for y in (-.95,.3,1.1):
  tuft(-.82,y,.12+(y+1.5)*1.28/3,.7)
def cliff():
 # layered upright cliff, flat top and irregular sides
 n=10;rng=random.Random(9)
 a=[2*pi*i/n for i in range(n)]
 vs=[]
 levels=[(0,1.0),(.55,1.13),(1.2,.98),(1.85,1.04),(2.43,.91),(2.55,.93)]
 for k,(z,s) in enumerate(levels):
  for i,ang in enumerate(a):vs.append((1.25*s*cos(ang)+rng.uniform(-.08,.08),.8*s*sin(ang)+rng.uniform(-.06,.06),z))
 fs=[tuple(reversed(range(n)))];inds=[0]
 ms=[mcolor(h) for h in pal['stone']+pal['earth']+pal['grass']]
 for k in range(len(levels)-1):
  for i in range(n):
   j=(i+1)%n;fs.extend([(k*n+i,k*n+j,(k+1)*n+j),(k*n+i,(k+1)*n+j,(k+1)*n+i)]);inds.extend([rng.randrange(5),rng.randrange(5)] if k<4 else [5,6])
 fs.append(tuple((len(levels)-1)*n+i for i in range(n)));inds.append(8)
 mesh('Cliff rock layers',vs,fs,ms,inds)
 for z,x in [(.55,-.45),(1.1,.28),(1.65,-.38),(2.1,.45)]:
  ico('Climbing ledge',(x,-.79,z),(.31,.25,.105),'stone')
 for x in (-.65,.55):tuft(x,-.2,2.55,.8)
def tree():
 pts=[(0,0,0),(.04,0,.46),(-.07,.02,1.05),(.09,.04,1.68),(.05,.03,2.18)]
 for i in range(len(pts)-1):rod('Trunk',pts[i],pts[i+1],.22-i*.04,.18-i*.04,mat('bark',i),8)
 for a in (0,2.2,4.4):rod('Root',(0,0,.16),(.38*cos(a),.38*sin(a),.035),.13,.035,mat('bark',0),6)
 branches=[((-.08,.02,1.05),(-.72,.05,1.9)),((.06,.02,1.3),(.76,.10,2.13)),((.07,.03,1.68),(.05,.52,2.35))]
 for p,q in branches:rod('Branch',p,q,.105,.035,mat('bark',1),7)
 for loc,sc in [((-.67,.03,2.04),(.77,.7,.68)),((.7,.11,2.23),(.8,.67,.73)),((.01,.46,2.55),(.76,.7,.72)),((.03,-.21,2.65),(.81,.75,.78)),((-.19,-.55,2.15),(.63,.52,.51))]:
  o=ico('Amber canopy',loc,sc,'leaf',2)
  o.rotation_euler=(.13,-.1,random.uniform(0,pi))
def bush():
 for loc,sc in [((0,0,.32),(.53,.43,.41)),((-.4,.02,.25),(.35,.32,.31)),((.4,.05,.24),(.36,.32,.3)),((.03,.28,.22),(.38,.3,.26)),((-.08,-.23,.19),(.4,.27,.25))]:ico('Leaf cluster',loc,sc,'bush',2)
 for x,y,z in [(-.28,-.27,.39),(.2,-.35,.35),(.42,-.16,.42)]:
  ico('Berry',(x,y,z),(.055,.055,.055),'flower')
def bridge():
 # x axis length 4, deck height 0.13 end, sagging center to .04
 def z(x):return .06+.21*(abs(x)/2)**2
 for i in range(14):
  x=-1.85+i*3.7/13
  box('Wood plank',(x,0,z(x)),(.265,1.15,.12),mat('wood',i),.024,rot=(0,-math.atan(.105*x/2),0))
 for x in (-1.89,1.89):
  for y in (-.61,.61):
   rod('Tapered support',(x,y,0),(x,y,1.02),.085,.067,mat('bark',1),8)
   ico('Post cap',(x,y,1.02),(.091,.091,.074),'wood')
 for y in (-.61,.61):
  for k in range(12):
   a=-1.89+k*3.78/12;b=a+3.78/12
   for elev in (.42,.81):
    rod('Rope handrail',(a,y,z(a)+elev),(b,y,z(b)+elev),.026,.026,mat('rope',0),6)
  for x in (-1.27,-.63,0,.63,1.27):rod('Vertical rope',(x,y,z(x)+.04),(x,y,z(x)+.81),.017,.017,mat('rope',1),5)
def coin():
 h=.34
 disk('Coin body',.32,.085,(0,0,h),mat('gold',0,kind='metal'))
 for y in (-.05,.05):
  disk('Inset face',.262,.014,(0,y,h),mat('gold',2,kind='metal'))
  torus('Raised border',(0,y*1.12,h),.278,.026,mat('gold',1,kind='metal'))
  vs=[(0,y*1.45,h)]
  for i in range(10):
   a=pi/2+i*pi/5;r=.18 if i%2==0 else .083;vs.append((r*cos(a),y*1.45,h+r*sin(a)))
  mesh('Star emblem',vs,[(0,i+1,(i+1)%10+1) if y<0 else (0,(i+1)%10+1,i+1) for i in range(10)],[mat('gold',3,kind='metal')])
def portal():
 box('Stone plinth',(0,0,.115),(2.25,.85,.23),mat('stone',1),.07)
 for x in (-.82,.82):
  for i in range(3):box('Pillar block',(x,0,.25+i*.38+.16),(.42,.57,.35),mat('stone',i+1),.045)
  box('Pillar cap',(x,0,1.4),(.52,.64,.17),mat('earth',1),.035)
 # arch from (±.82, 1.43), rise .85
 n=9
 for i in range(n):
  a=i*pi/n+.012;b=(i+1)*pi/n-.012
  vs=[]
  for y in (-.31,.31):
   for r,t in [(.62,a),(1.04,a),(1.04,b),(.62,b)]:vs.append((r*cos(t),y,1.43+r*sin(t)))
  mesh('Arch voussoir',vs,[(1,2,3,0),(7,6,5,4),(4,5,1,0),(5,6,2,1),(6,7,3,2),(7,4,0,3)],[mat('stone',i)])
 # turquoise inlay follows inner arch, not solid portal surface
 for y in (-.325,.325):
  for i in range(15):
   a=i*pi/15;b=(i+1)*pi/15
   rod('Magic arch inlay',(.7*cos(a),y,1.43+.7*sin(a)),(.7*cos(b),y,1.43+.7*sin(b)),.033,.033,mat('portal',0,kind='glow'),6)
  for x in (-.69,.69):rod('Magic pillar inlay',(x,y,.32),(x,y,1.43),.028,.028,mat('portal',1,kind='glow'),6)
 ico('Keystone crystal',(0,-.37,2.28),(.12,.075,.2),'stone',1)
 o=rod('Glowing gem',(0,-.45,2.08),(0,-.45,2.43),.09,.015,mat('portal',1,kind='glow'),6)
# shared vertex color materials, one draw call per category
def vertexmat(kind):
 m=bpy.data.materials.new('Lumora_'+kind);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');v=m.node_tree.nodes.new('ShaderNodeVertexColor');v.layer_name='Color'
 m.node_tree.links.new(v.outputs['Color'],p.inputs['Base Color'])
 p.inputs['Roughness'].default_value=.85 if kind=='base' else .35
 if kind=='metal':p.inputs['Metallic'].default_value=.55
 if kind=='glow':m.node_tree.links.new(v.outputs['Color'],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=1.6
 return m
vm={k:vertexmat(k) for k in ('base','metal','glow')}
def batch_mesh(name,objs):
 bpy.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();o=bpy.context.object;o.name=name
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 d=o.data
 old=list(d.materials);face=[(old[p.material_index].diffuse_color[:],old[p.material_index].name.rsplit('_',1)[-1]) for p in d.polygons]
 attr=d.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
 kinds=sorted(set(k for c,k in face));d.materials.clear()
 for k in kinds:d.materials.append(vm[k])
 for p,(c,k) in zip(d.polygons,face):
  p.material_index=kinds.index(k)
  for l in p.loop_indices:attr.data[l].color=c
 d.color_attributes.active_color=attr
 d.calc_loop_triangles()
 # normals are generated from face geometry, original flat shading deliberately retained
 return o
spec=[
 ('01_Island_Large',lambda:island(3.2,2.6,1.9,22,5),'Large grass island','Walkable top z=1.9m; static simplified collider.'),
 ('02_Island_Medium',lambda:island(2,1.65,1.35,17,10),'Medium grass island','Walkable top z=1.35m; static simplified collider.'),
 ('03_Island_Small',lambda:island(.97,.85,.7,12,17),'Small jumping island','Walkable top z=0.7m; static simplified collider.'),
 ('04_Ramp',ramp,'Grassy ramp','Slope rises 0.12m to 1.4m along +Y in Blender.'),
 ('05_Cliff',cliff,'Climbing cliff','Climbable facade on -Y in Blender. Top z=2.55m.'),
 ('06_Tree_Amber',tree,'Amber tree','Use capsule for trunk; foliage no collider.'),
 ('07_Bush',bush,'Berry bush','Decorative; no collider.'),
 ('08_Rope_Bridge',bridge,'Rope bridge','Deck along X; use segmented box colliders.'),
 ('09_Coin',coin,'Golden coin','Trigger sphere; spin in game.'),
 ('10_Exit_Portal',portal,'Exit portal','Trigger box through open arch; add animated portal effect in engine.')]
records=[];assetobjs=[]
for name,fn,label,note in spec:
 before=set(bpy.data.objects);fn();objs=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
 o=batch_mesh(name,objs)
 # Correct face normals for closed shapes; source geometry faces built outward, primitives default correct.
 d=o.data
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 bpy.ops.export_scene.gltf(filepath=f'{OUT}/assets/{name}.glb',export_format='GLB',use_selection=True,export_animations=False,export_materials='EXPORT',export_yup=True)
 d.calc_loop_triangles();records.append({'asset':name,'label':label,'triangles':len(d.loop_triangles),'vertices':len(d.vertices),'materials':len(d.materials),'dimensions_blender_m':[round(x,3) for x in o.dimensions],'collision_guidance':note})
 assetobjs.append(o);print('ASSET',name,records[-1],flush=True)
 # hide previous models for later rendering
 o.hide_render=True;o.hide_set(True)
# render asset cards using actual geometry in workbench vertex-color shading
scene.render.engine='BLENDER_WORKBENCH'
scene.render.resolution_x=720;scene.render.resolution_y=540;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
sh=scene.display.shading;sh.light='STUDIO';sh.studio_light='paint.sl';sh.color_type='VERTEX';sh.show_shadows=True;sh.show_cavity=True;sh.cavity_type='BOTH';sh.curvature_ridge_factor=1.25;sh.curvature_valley_factor=.65;sh.background_type='WORLD';scene.world=bpy.data.worlds.new('Preview World');scene.world.color=(.075,.105,.125)
bpy.ops.object.camera_add();cam=bpy.context.object;scene.camera=cam;cam.data.type='ORTHO'
os.makedirs(f'{OUT}/previews',exist_ok=True)
for o,record in zip(assetobjs,records):
 o.hide_render=False;o.hide_set(False)
 corners=[o.matrix_world@Vector(c) for c in o.bound_box]
 center=sum(corners,Vector())/8
 v=Vector((4,-6,3.5)) if 'Coin' not in o.name else Vector((1,-6,1.4))
 cam.location=center+v.normalized()*12;cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
 inv=cam.rotation_euler.to_matrix().transposed();local=[inv@(c-center) for c in corners]
 w=max(p.x for p in local)-min(p.x for p in local);h=max(p.y for p in local)-min(p.y for p in local)
 cam.data.ortho_scale=max(w,h*720/540)*1.18
 scene.render.filepath=f'{OUT}/previews/{o.name}.png'
 bpy.ops.render.render(write_still=True)
 o.hide_render=True;o.hide_set(True)
# Arrange editable source objects on one display grid (asset object meshes remain authored around origin)
bpy.data.objects.remove(cam,do_unlink=True)
for i,o in enumerate(assetobjs):
 o.hide_set(False);o.hide_render=False;o.location=((i%5-2)*7.5,(1-i//5)*7.0,0)
 c=bpy.data.collections.new(o.name);scene.collection.children.link(c)
 for old in list(o.users_collection):old.objects.unlink(o)
 c.objects.link(o)
 o.asset_mark()
bpy.ops.object.select_all(action='DESELECT')
scene.render.engine='BLENDER_EEVEE_NEXT'
for screen in bpy.data.screens:
 for a in screen.areas:
  if a.type=='VIEW_3D':
   sp=a.spaces.active;sp.shading.type='SOLID';sp.shading.color_type='VERTEX';sp.region_3d.view_location=(0,3,0);sp.region_3d.view_distance=36;sp.region_3d.view_rotation=Vector((-.4,1,-.8)).to_track_quat('-Z','Y');sp.region_3d.view_perspective='ORTHO'
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/Lumora_Environment.blend')
with open(f'{OUT}/manifest.json','w') as f:json.dump(records,f,indent=2)
