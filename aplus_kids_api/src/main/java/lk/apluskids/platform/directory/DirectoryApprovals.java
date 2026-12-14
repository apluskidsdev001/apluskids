package lk.apluskids.platform.directory;

import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static lk.apluskids.platform.directory.DirectorySupport.*;

@Service
public class DirectoryApprovals {
    final DirectorySupport db; final DirectoryEdits edits; final DirectoryAccountActions accounts;
    public DirectoryApprovals(DirectorySupport db,DirectoryEdits edits,DirectoryAccountActions accounts){this.db=db;this.edits=edits;this.accounts=accounts;}
    @Transactional
    public Map<String,Object> selection(Actor actor,Map<String,Object> body){
        UUID id=UUID.randomUUID();Map<String,Object> filters=object(body.get("filters"));var f=DirectoryFilters.from(filters);
        db.jdbc.update("INSERT INTO directory_selections(id,actor_id,filters) VALUES(?,?,?::jsonb)",id,actor.id(),json(filters));
        if(Boolean.TRUE.equals(body.get("allMatching"))){
            var args=new ArrayList<Object>();args.add(id);args.addAll(f.args());
            db.jdbc.update("INSERT INTO directory_selection_items(selection_id,person_id,version) SELECT ?,r.id,r.version FROM directory_people r"+f.sql(),args.toArray());
        }else{
            var ids=ids(body.get("ids"),1000); if(ids.isEmpty())throw invalid("Select at least one record.");
            for(UUID ref:ids){int n=db.jdbc.update("INSERT INTO directory_selection_items SELECT ?,id,version FROM directory_people WHERE id=? AND state<>'ERASED'",id,ref);if(n!=1)throw conflict("A selected record is no longer available.");}
        }
        long count=db.count("SELECT count(*) FROM directory_selection_items WHERE selection_id=?",id);if(count==0)throw invalid("No records match this selection.");
        return Map.of("id",id,"count",count,"expiresInMinutes",60);
    }
    @Transactional
    public Map<String,Object> request(Actor actor,Map<String,Object> body){
        String action=required(body,"action",30),reason=required(body,"reason",1000);UUID id=UUID.randomUUID();
        if(!Set.of("ARCHIVE","RESTORE","MERGE","UNDO_MERGE","EDIT","LOCATION_REPAIR","LOCATION_ALIAS","ACCOUNT_ARCHIVE","ACCOUNT_RESTORE","ACCOUNT_PURGE").contains(action))throw invalid("Choose a supported approval action.");
        Map<String,Object> payload=object(body.get("payload"));
        Object expectedVersion=payload.get("version");
        if(action.startsWith("ACCOUNT_")) payload=accounts.prepare(action,payload);
        if(action.equals("EDIT"))payload=edits.normalize(payload,12+db.count("SELECT count(*) FROM directory_methods m JOIN directory_selection_items i ON i.person_id=m.person_id JOIN directory_selections s ON s.id=i.selection_id WHERE s.id=? AND s.actor_id=?",uuid(body.get("selectionId")),actor.id()));
        if(action.equals("LOCATION_ALIAS"))validateAlias(payload);
        db.jdbc.update("INSERT INTO directory_approvals(id,action,requester_id,reason,payload) VALUES(?,?,?,?,?::jsonb)",id,action,actor.id(),reason,json(payload));
        if(action.equals("UNDO_MERGE")) {
            var merge=db.one("SELECT * FROM directory_merges WHERE id=? AND undone_at IS NULL",uuid(payload.get("mergeId")));
            var versions=object(merge.get("after_versions"));
            for(var entry:versions.entrySet())addTarget(id,uuid(entry.getKey()),((Number)entry.getValue()).longValue());
        }else if(!action.startsWith("ACCOUNT_")&&!action.equals("LOCATION_ALIAS")){
            UUID selection=uuid(body.get("selectionId"));
            if(db.count("SELECT count(*) FROM directory_selections WHERE id=? AND actor_id=? AND expires_at>now()",selection,actor.id())!=1)throw conflict("The selection expired. Select records again.");
            if(db.count("SELECT count(*) FROM directory_selection_items s JOIN directory_people r ON r.id=s.person_id WHERE s.selection_id=? AND s.version<>r.version",selection)>0)throw conflict("Some selected records changed. Refresh and select again.");
            db.jdbc.update("""
                INSERT INTO directory_approval_targets(approval_id,person_id,version,snapshot)
                SELECT ?,r.id,r.version,jsonb_build_object('profile',to_jsonb(r),'methods',(SELECT coalesce(jsonb_agg(to_jsonb(m)-'person_id'),'[]') FROM directory_methods m WHERE m.person_id=r.id),'sources',(SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]') FROM directory_sources s WHERE s.person_id=r.id))
                FROM directory_selection_items i JOIN directory_people r ON r.id=i.person_id WHERE i.selection_id=?
                """,id,selection);
        }
        long count=db.count("SELECT count(*) FROM directory_approval_targets WHERE approval_id=?",id);
        if(action.equals("EDIT")&&count!=1)throw invalid("Submit one profile correction per request.");
        if(action.equals("EDIT")){
            if(expectedVersion==null||db.count("SELECT count(*) FROM directory_approval_targets WHERE approval_id=? AND version=?",id,longVersion(expectedVersion))!=1)throw conflict("This profile changed while you were editing. Refresh it and review the current values.");
            if(db.count("SELECT count(*) FROM directory_approval_targets t JOIN directory_sources s ON s.person_id=t.person_id WHERE t.approval_id=? AND s.source_type IN ('REGISTERED','GUEST')",id)>0&&payload.get("birth_date")==null)throw invalid("A linked profile requires its full birth date. Resolve the year before submitting this correction.");
            if(text(payload,"address").length()>300&&db.count("SELECT count(*) FROM directory_approval_targets t JOIN directory_sources s ON s.person_id=t.person_id WHERE t.approval_id=? AND s.source_type='REGISTERED'",id)>0)throw invalid("Registered profile addresses must be at most 300 characters.");
        }
        if(action.equals("MERGE")){
            if(count<2||count>10)throw invalid("Compare between 2 and 10 records for one merge.");
            UUID survivor=uuid(payload.get("survivorId"));if(db.count("SELECT count(*) FROM directory_approval_targets WHERE approval_id=? AND person_id=?",id,survivor)!=1)throw invalid("The surviving record must be in the selection.");
            Map<String,Object> compared=object(payload.get("comparedVersions"));
            if(compared.size()!=count)throw invalid("Refresh the comparison before requesting a merge.");
            for(var entry:compared.entrySet())if(db.count("SELECT count(*) FROM directory_approval_targets WHERE approval_id=? AND person_id=? AND version=?",id,uuid(entry.getKey()),longVersion(entry.getValue()))!=1)throw conflict("A record changed while you were comparing it. Refresh the comparison.");
            var chosen=edits.normalize(object(payload.get("values")),12+db.count("SELECT count(*) FROM directory_methods m JOIN directory_approval_targets t ON t.person_id=m.person_id WHERE t.approval_id=?",id));payload.put("values",chosen);
            if(db.count("SELECT count(*) FROM directory_approval_targets t JOIN directory_people p ON p.id=t.person_id WHERE t.approval_id=? AND p.state<>'ACTIVE'",id)>0)throw invalid("Only active records can be merged.");
            db.jdbc.update("UPDATE directory_approvals SET payload=?::jsonb WHERE id=?",json(payload),id);
        }
        if(action.equals("LOCATION_REPAIR")) {
            if(!Set.of("SWAPPED_DISTRICT","DISTRICT_ALIAS").contains(text(payload,"mode")))throw invalid("Choose a reviewed location repair type.");
            // Preview every proposed value before approving; do not derive decisions again at execution.
            for(var target:db.rows("SELECT person_id,snapshot FROM directory_approval_targets WHERE approval_id=?",id)){
                var proposal=repairProposal(uuid(target.get("person_id")),object(target.get("snapshot")),text(payload,"mode"));
                if(proposal==null)throw invalid("The selection includes records without this repair suggestion. Filter the review queue first.");
                db.jdbc.update("UPDATE directory_approval_targets SET snapshot=snapshot||jsonb_build_object('proposal',?::jsonb) WHERE approval_id=? AND person_id=?",json(proposal),id,uuid(target.get("person_id")));
            }
        }
        if(!action.startsWith("ACCOUNT_")&&!action.equals("LOCATION_ALIAS")&&count==0)throw invalid("Select records for this action.");
        int total=action.startsWith("ACCOUNT_")?((List<?>)payload.get("accounts")).size():action.equals("LOCATION_ALIAS")?1:(int)count;
        db.jdbc.update("UPDATE directory_approvals SET total=? WHERE id=?",total,id);
        return detail(id,0);
    }
    private void addTarget(UUID approval,UUID person,long version){
        var row=db.one("SELECT version FROM directory_people WHERE id=?",person);if(((Number)row.get("version")).longValue()!=version)throw conflict("Later changes prevent a safe undo. Review the current record instead.");
        db.jdbc.update("INSERT INTO directory_approval_targets(approval_id,person_id,version,snapshot) VALUES(?,?,?,?::jsonb)",approval,person,version,json(edits.snapshot(person)));
    }
    public Map<String,Object> detail(UUID id,int page){
        if(page<0||page>1000000)throw invalid("Invalid approval page.");
        var result=new LinkedHashMap<>(db.one("SELECT a.*,u.account_holder_name requester,v.account_holder_name approver FROM directory_approvals a LEFT JOIN users u ON u.public_id=a.requester_id LEFT JOIN users v ON v.public_id=a.approver_id WHERE a.id=?",id));
        result.put("targets",db.rows("SELECT t.*,p.full_name current_name,p.version current_version FROM directory_approval_targets t JOIN directory_people p ON p.id=t.person_id WHERE approval_id=? ORDER BY person_id LIMIT 50 OFFSET ?",id,page*50));
        result.put("merges",db.rows("SELECT id,survivor_id,created_at,undone_at FROM directory_merges WHERE approval_id=?",id));result.put("page",page);return result;
    }
    public List<Map<String,Object>> list(){return db.rows("SELECT a.id,a.action,a.requester_id,a.approver_id,a.reason,a.status,a.total,a.processed,a.result,a.created_at,a.expires_at,u.account_holder_name requester,v.account_holder_name approver FROM directory_approvals a LEFT JOIN users u ON u.public_id=a.requester_id LEFT JOIN users v ON v.public_id=a.approver_id ORDER BY a.created_at DESC LIMIT 100");}
    @Transactional
    public Map<String,Object> decide(Actor actor,UUID id,Map<String,Object> body){
        var request=db.one("SELECT * FROM directory_approvals WHERE id=? FOR UPDATE",id);String decision=required(body,"decision",20),reason=required(body,"reason",1000);
        if(!request.get("status").equals("PENDING"))throw conflict("This request has already been decided.");
        if(Instant.parse(request.get("expires_at").toString()).isBefore(Instant.now()))throw conflict("This request expired. Submit a fresh request.");
        if(decision.equals("CANCEL")){
            if(!actor.id().toString().equals(request.get("requester_id")))throw error(HttpStatus.FORBIDDEN,"Only the requester can cancel this request.");
            db.jdbc.update("UPDATE directory_approvals SET status='CANCELLED',decision_reason=?,decided_at=now() WHERE id=?",reason,id);return detail(id,0);
        }
        if(!actor.canApprove())throw error(HttpStatus.FORBIDDEN,"A verified data approver or Super Admin must review this request.");
        if(actor.id().toString().equals(request.get("requester_id")))throw error(HttpStatus.FORBIDDEN,"A different administrator must approve or reject your request.");
        if(request.get("action").equals("ACCOUNT_PURGE")&&!actor.superAdmin())throw error(HttpStatus.FORBIDDEN,"Permanent account deletion requires a Super Admin.");
        if(!Set.of("APPROVE","REJECT").contains(decision))throw invalid("Choose Approve, Reject or Cancel.");
        if(decision.equals("APPROVE")){
            if(db.count("SELECT count(*) FROM directory_approval_targets t JOIN directory_people p ON p.id=t.person_id WHERE t.approval_id=? AND t.version<>p.version",id)>0)throw conflict("Records changed after this request was created. Reject it and submit a fresh request.");
            if(request.get("action").toString().startsWith("ACCOUNT_"))accounts.check(object(request.get("payload")));
        }
        db.jdbc.update("UPDATE directory_approvals SET status=?,approver_id=?,decision_reason=?,decided_at=now() WHERE id=?",decision.equals("APPROVE")?"APPROVED":"REJECTED",actor.id(),reason,id);
        return detail(id,0);
    }
    @Transactional
    public boolean work(UUID requestId){
        db.jdbc.update("UPDATE directory_approvals SET status='EXPIRED' WHERE status IN ('PENDING','APPROVED') AND expires_at<=now()");
        var queue=db.rows("SELECT * FROM directory_approvals WHERE id=? AND status IN ('APPROVED','APPLYING') AND action<>'ACCOUNT_PURGE' FOR UPDATE SKIP LOCKED",requestId);
        if(queue.isEmpty())return false;
        var request=queue.getFirst();UUID id=uuid(request.get("id")),actor=uuid(request.get("approver_id"));String action=request.get("action").toString(),reason=request.get("reason").toString();var payload=object(request.get("payload"));
        Actor current=db.actor(actor);if(!current.canApprove())throw error(HttpStatus.FORBIDDEN,"The approver no longer has approval permission.");
        db.jdbc.update("UPDATE directory_approvals SET status='APPLYING' WHERE id=?",id);
        if(action.startsWith("ACCOUNT_")){accounts.apply(actor,action,payload,reason);done(id);return true;}
        if(action.equals("LOCATION_ALIAS")){applyAlias(actor,payload);done(id);return true;}
        if(action.equals("MERGE")||action.equals("UNDO_MERGE")||action.equals("EDIT")){
            var targets=db.rows("SELECT t.person_id,t.version,p.state,p.version current_version FROM directory_approval_targets t JOIN directory_people p ON p.id=t.person_id WHERE approval_id=? ORDER BY p.id FOR UPDATE OF p",id);
            if(targets.stream().anyMatch(t->!t.get("version").equals(t.get("current_version")))){db.jdbc.update("UPDATE directory_approvals SET status='FAILED',result='A record changed after approval. Submit a fresh review.' WHERE id=?",id);return true;}
            if(action.equals("MERGE"))merge(actor,id,payload,reason,targets);
            else if(action.equals("UNDO_MERGE"))undo(actor,payload,reason);
            else edits.apply(actor,uuid(targets.getFirst().get("person_id")),payload,reason,true);
            db.jdbc.update("UPDATE directory_approval_targets SET outcome='APPLIED' WHERE approval_id=?",id);done(id);return true;
        }
        var targets=db.rows("SELECT t.*,p.version current_version,p.state FROM directory_approval_targets t JOIN directory_people p ON p.id=t.person_id WHERE approval_id=? AND outcome='PENDING' ORDER BY p.id FOR UPDATE OF p LIMIT 250",id);
        for(var t:targets){
            UUID person=uuid(t.get("person_id"));String outcome="APPLIED";
            if(!t.get("version").equals(t.get("current_version")))outcome="STALE";
            else if(action.equals("ARCHIVE")&&!t.get("state").equals("ACTIVE")||action.equals("RESTORE")&&!t.get("state").equals("ARCHIVED"))outcome="STALE";
            else if(action.equals("LOCATION_REPAIR"))edits.apply(actor,person,object(object(t.get("snapshot")).get("proposal")),reason,true);
            else{
                Object before=edits.snapshot(person);db.jdbc.update("UPDATE directory_people SET state=?,version=version+1,edited=true,updated_at=now() WHERE id=?",action.equals("ARCHIVE")?"ARCHIVED":"ACTIVE",person);
                edits.audit(person,actor,action,reason,before,edits.snapshot(person));
            }
            db.jdbc.update("UPDATE directory_approval_targets SET outcome=? WHERE approval_id=? AND person_id=?",outcome,id,person);
        }
        long pending=db.count("SELECT count(*) FROM directory_approval_targets WHERE approval_id=? AND outcome='PENDING'",id),stale=db.count("SELECT count(*) FROM directory_approval_targets WHERE approval_id=? AND outcome<>'APPLIED' AND outcome<>'PENDING'",id);
        db.jdbc.update("UPDATE directory_approvals SET processed=total-?,status=?,result=?,applied_at=CASE WHEN ?=0 THEN now() ELSE NULL END WHERE id=?",pending,pending==0?(stale==0?"APPLIED":"PARTIAL"):"APPLYING",stale==0?null:stale+" changed records were skipped; create a fresh request for them.",pending,id);
        return true;
    }
    private void done(UUID id){db.jdbc.update("UPDATE directory_approvals SET status='APPLIED',processed=total,applied_at=now() WHERE id=?",id);}
    private void merge(UUID actor,UUID approval,Map<String,Object> payload,String reason,List<Map<String,Object>> targets){
        UUID survivor=uuid(payload.get("survivorId"));Map<String,Object> before=new LinkedHashMap<>();
        for(var target:targets){UUID person=uuid(target.get("person_id"));if(!target.get("state").equals("ACTIVE"))throw conflict("Only active records can be merged.");before.put(person.toString(),edits.snapshot(person));}
        // Only directory identity links move. Login ownership, verification and programme records stay intact.
        for(var target:targets){UUID person=uuid(target.get("person_id"));if(person.equals(survivor))continue;
            db.jdbc.update("UPDATE directory_sources SET person_id=? WHERE person_id=?",survivor,person);
            db.jdbc.update("UPDATE directory_people SET state='MERGED',merged_into=?,version=version+1,edited=true,updated_at=now() WHERE id=?",survivor,person);
        }
        var values=object(payload.get("values"));
        // Preserve every distinct contact method from all selected records as an unverified directory method.
        List<Object> allMethods=new ArrayList<>((List<?>)values.get("methods"));Set<String> keys=new HashSet<>();for(Object m:allMethods){var x=object(m);keys.add(x.get("kind")+":"+x.get("value"));}
        for(Object snap:before.values())for(Object raw:(List<?>)object(snap).get("methods")){var m=object(raw);if(keys.add(m.get("kind")+":"+m.get("value")))allMethods.add(m);}
        values.put("methods",allMethods);edits.apply(actor,survivor,values,reason,false);
        Map<String,Object> versions=new LinkedHashMap<>();
        for(var key:before.keySet()){UUID person=uuid(key);var after=edits.snapshot(person);versions.put(key,object(after.get("profile")).get("version"));edits.audit(person,actor,"MERGE",reason,before.get(key),after);}
        db.jdbc.update("INSERT INTO directory_merges(approval_id,survivor_id,before_data,after_versions) VALUES(?,?,?::jsonb,?::jsonb)",approval,survivor,json(before),json(versions));
    }
    private void undo(UUID actor,Map<String,Object> payload,String reason){
        UUID mergeId=uuid(payload.get("mergeId"));var merge=db.one("SELECT * FROM directory_merges WHERE id=? AND undone_at IS NULL FOR UPDATE",mergeId);var before=object(merge.get("before_data"));var versions=object(merge.get("after_versions"));
        for(var entry:versions.entrySet())if(db.count("SELECT count(*) FROM directory_people WHERE id=? AND version=?",uuid(entry.getKey()),entry.getValue())!=1)throw conflict("Later changes prevent undoing this merge safely.");
        for(var entry:before.entrySet()){
            UUID person=uuid(entry.getKey());var saved=object(entry.getValue());var profile=object(saved.get("profile"));Object current=edits.snapshot(person);
            for(Object raw:(List<?>)saved.get("sources")){var s=object(raw);db.jdbc.update("UPDATE directory_sources SET person_id=? WHERE source_type=? AND source_id=?",person,s.get("source_type"),uuid(s.get("source_id")));}
            var values=new LinkedHashMap<>(profile);values.put("methods",saved.get("methods"));edits.apply(actor,person,values,reason,false);
            db.jdbc.update("UPDATE directory_people SET state=?,merged_into=?::uuid,edited=?,version=version+1,updated_at=now() WHERE id=?",profile.get("state"),profile.get("merged_into"),profile.get("edited"),person);
            edits.audit(person,actor,"UNDO_MERGE",reason,current,edits.snapshot(person));
        }
        db.jdbc.update("UPDATE directory_merges SET undone_at=now() WHERE id=?",mergeId);
    }
    private Map<String,Object> repairProposal(UUID id,Map<String,Object> snapshot,String mode){
        var p=object(snapshot.get("profile"));List<Map<String,Object>> candidates;
        if(mode.equals("SWAPPED_DISTRICT"))candidates=db.rows("SELECT DISTINCT a.code,a.province_code,directory_normal_phone(i.district) phone FROM directory_sources s JOIN imported_child_records i ON s.source_type='IMPORTED' AND i.public_id=s.source_id JOIN directory_areas a ON a.kind='DISTRICT' AND lower(a.name)=lower(trim(i.raw_phone)) WHERE s.person_id=? AND directory_normal_phone(i.district) IS NOT NULL",id);
        else candidates=db.rows("SELECT code,province_code,NULL::text phone FROM directory_areas WHERE kind='DISTRICT' AND name='Moneragala' AND ?='monaragala'",text(p,"original_district").toLowerCase(Locale.ROOT));
        if(candidates.size()!=1)return null;var c=candidates.getFirst();p.put("country_code","LK");p.put("province_code",c.get("province_code"));p.put("district_code",c.get("code"));p.put("location_status","CONFIRMED");
        List<Object> methods=new ArrayList<>((List<?>)snapshot.get("methods"));if(c.get("phone")!=null&&methods.stream().noneMatch(m->c.get("phone").equals(object(m).get("value"))))methods.add(Map.of("kind","PHONE","value",c.get("phone"),"original",Objects.toString(p.get("original_district"),""),"verified",false));
        p.put("methods",methods);return p;
    }
    private void validateAlias(Map<String,Object> p){required(p,"name",120);String district=required(p,"district",40);if(db.count("SELECT count(*) FROM directory_areas WHERE code=? AND kind='DISTRICT'",district)!=1)throw invalid("Choose a district for this locality.");if(!text(p,"placeId").isEmpty()&&db.count("SELECT count(*) FROM directory_places WHERE id=? AND district_code=?",uuid(p.get("placeId")),district)!=1)throw invalid("Choose a locality in that district.");}
    private void applyAlias(UUID actor,Map<String,Object> p){
        validateAlias(p);
        if(text(p,"placeId").isEmpty())db.jdbc.update("INSERT INTO directory_places(name,district_code,kind,created_by) VALUES(?,?,'LOCALITY',?) ON CONFLICT(name,district_code,kind) DO NOTHING",text(p,"name"),text(p,"district"),actor);
        else db.jdbc.update("INSERT INTO directory_location_aliases(alias,place_id,approved_by) VALUES(?,?,?)",text(p,"name"),uuid(p.get("placeId")),actor);
    }
    private static long longVersion(Object value){
        if(value==null)throw invalid("A valid record version is required.");
        try{return Long.parseLong(value.toString().trim());}
        catch(NumberFormatException e){throw invalid("A valid record version is required.");}
    }
    static List<UUID> ids(Object raw,int max){if(!(raw instanceof List<?> values)||values.size()>max)throw invalid("Select at most "+max+" records, or use all matching results.");return values.stream().map(DirectorySupport::uuid).distinct().sorted(Comparator.comparing(UUID::toString)).toList();}
}
