import bpy,struct,json,math
from pathlib import Path
from mathutils import Vector
root=Path(__file__).parent
report=[]
for p in sorted((root/'assets').glob('*.glb')):
 data=p.read_bytes();magic,ver,size=struct.unpack_from('<4sII',data);assert magic==b'glTF' and ver==2 and size==len(data)
 n,kind=struct.unpack_from('<I4s',data,12);g=json.loads(data[20:20+n]);assert kind==b'JSON'
 assert len(g['skins'])==1 and not any('uri' in x for x in g.get('buffers',[])+g.get('images',[]))
 pr=[p for m in g['meshes'] for p in m['primitives']]
 assert all({'POSITION','NORMAL','COLOR_0','JOINTS_0','WEIGHTS_0'}<=set(x['attributes']) for x in pr)
 tri=sum(g['accessors'][x['indices']]['count']//3 for x in pr)
 clips=[]
 for a in g['animations']:
  secs=max(g['accessors'][s['input']]['max'][0] for s in a['samplers']);assert secs>0
  clips.append({'name':a['name'],'duration_seconds':round(secs,3)})
 bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(p))
 arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE');ob=next(o for o in bpy.context.scene.objects if o.type=='MESH')
 ob.data.calc_loop_triangles();assert len(ob.data.loop_triangles)==tri
 assert all(abs(sum(vg.weight for vg in v.groups)-1)<.01 for v in ob.data.vertices)
 ad=arm.animation_data;assert ad
 tracks=list(ad.nla_tracks)
 for tr in tracks:tr.mute=True
 ad.action=None
 motion={}
 for clip in clips:
  matches=[tr for tr in tracks if tr.name==clip['name'] or any(st.action.name==clip['name'] or st.name==clip['name'] for st in tr.strips)]
  if matches:
   tr=matches[0];tr.mute=False
   start,end=tr.strips[0].frame_start,tr.strips[0].frame_end
   # sample actual deformed mesh at 6 points
   samples=[]
   for k in range(6):
    frame=round(start+(end-start)*k/6);bpy.context.scene.frame_set(frame)
    dg=bpy.context.evaluated_depsgraph_get();obj_eval=ob.evaluated_get(dg);mesh=obj_eval.to_mesh()
    vs=[v.co.copy() for v in mesh.vertices];assert all(math.isfinite(x) for v in vs for x in v)
    obj_eval.to_mesh_clear();samples.append(vs)
   delta=max((v-u).length for sample in samples[1:] for u,v in zip(samples[0],sample))
   assert delta>.002,(p,clip,delta);motion[clip['name']]=round(delta,4)
   tr.mute=True
  else:
   raise RuntimeError(f'No imported NLA track {clip} in {p}; {[(t.name,[s.action.name for s in t.strips]) for t in tracks]}')
 r=dict(character=p.stem,filename='assets/'+p.name,triangles=tri,bytes=len(data),joints=len(g['skins'][0]['joints']),render_primitives=len(pr),clips=clips,max_sampled_deformation_m=motion)
 report.append(r);print('PASSED',r,flush=True)
json.dump({'batch':'Willowbrook and Whispering Woods','characters':report},open(root/'manifest.json','w'),indent=2)
