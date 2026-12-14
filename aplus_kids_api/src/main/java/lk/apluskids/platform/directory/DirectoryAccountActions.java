package lk.apluskids.platform.directory;

import java.util.*;
import lk.apluskids.platform.adminmanagement.AccountPermanentDeletionService;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static lk.apluskids.platform.directory.DirectorySupport.*;

/** Approval binds account identity and dependent child/activity versions, then retains the existing OTP safeguard. */
@Service
public class DirectoryAccountActions {
    final DirectorySupport db; final AccountPermanentDeletionService permanent; final KidsChampAdminService audit;
    public DirectoryAccountActions(DirectorySupport db,AccountPermanentDeletionService permanent,KidsChampAdminService audit){this.db=db;this.permanent=permanent;this.audit=audit;}
    @Transactional
    public void requestOwnDeletion(UUID userId){
        db.one("SELECT id FROM users WHERE public_id=? FOR UPDATE",userId);
        if(db.count("SELECT count(*) FROM directory_approvals WHERE requester_id=? AND action='ACCOUNT_PURGE' AND status IN ('PENDING','APPROVED','APPLYING')",userId)>0)throw conflict("Your account deletion request is already awaiting administrator approval.");
        var payload=prepare("ACCOUNT_PURGE",Map.of("accounts",List.of(Map.of("accountType","REGISTERED","id",userId))));
        db.jdbc.update("INSERT INTO directory_approvals(action,requester_id,reason,payload,total) VALUES('ACCOUNT_PURGE',?,'The account holder requested permanent deletion after confirming their password',?::jsonb,1)",userId,json(payload));
    }
    public Map<String,Object> prepare(String action,Map<String,Object> payload){
        if(!(payload.get("accounts") instanceof List<?> list)||list.isEmpty()||list.size()>100)throw invalid("Select 1 to 100 family or guest accounts.");
        List<Map<String,Object>> targets=new ArrayList<>();Set<String> keys=new HashSet<>();
        for(Object raw:list){var target=object(raw);String type=required(target,"accountType",20);UUID id=uuid(target.get("id"));
            if(!keys.add(type+":"+id))throw invalid("Each account may appear only once.");targets.add(accountSnapshot(type,id));
        }
        return new LinkedHashMap<>(Map.of("accounts",targets,"action",action));
    }
    private Map<String,Object> accountSnapshot(String type,UUID id){
        Map<String,Object> account;
        if(type.equals("REGISTERED")){
            if(db.count("SELECT count(*) FROM users u WHERE public_id=? AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.name IN ('ROLE_ADMIN','ROLE_SUPER_ADMIN')) OR EXISTS(SELECT 1 FROM administrator_memberships m WHERE m.user_id=u.id))",id)>0)throw error(HttpStatus.FORBIDDEN,"Administrator accounts cannot be removed through the family directory.");
            account=db.one("SELECT public_id id,account_holder_name name,email,phone_e164 phone,status,version,deleted_at FROM users WHERE public_id=?",id);
        }else if(type.equals("GUEST"))account=db.one("SELECT public_id id,parent_name name,email,phone_e164 phone,deleted_at,submission_count FROM kids_champ_guest_contacts WHERE public_id=?",id);
        else throw invalid("Choose a registered or guest account.");
        List<Map<String,Object>> linked=db.rows("SELECT s.source_type,s.source_id,s.person_id,s.observed_version,p.version,p.state FROM directory_sources s JOIN directory_people p ON p.id=s.person_id WHERE account_type=? AND account_id=? ORDER BY s.source_type,s.source_id",type,id);
        List<Map<String,Object>> activities=db.rows("SELECT s.public_id,s.version,s.child_profile_id,s.guest_participant_id FROM kids_champ_submissions s WHERE "+(type.equals("REGISTERED")?"s.user_id=(SELECT id FROM users WHERE public_id=?)":"s.guest_contact_id=(SELECT id FROM kids_champ_guest_contacts WHERE public_id=?)")+" ORDER BY s.public_id",id);
        var result=new LinkedHashMap<String,Object>();result.put("accountType",type);result.put("id",id.toString());result.put("account",account);result.put("linked",linked);result.put("activities",activities);return result;
    }
    public void check(Map<String,Object> payload){
        for(Object raw:(List<?>)payload.get("accounts")){var old=object(raw);var current=accountSnapshot(text(old,"accountType"),uuid(old.get("id")));if(!parse(json(current)).equals(parse(json(old))))throw conflict("An account or its linked records changed. Submit a new deletion request so the reviewer sees the current dependencies.");}
    }
    public void apply(UUID actor,String action,Map<String,Object> payload,String reason){
        lockAccounts(payload);check(payload);
        boolean restore=action.equals("ACCOUNT_RESTORE");
        for(Object raw:(List<?>)payload.get("accounts")){
            var item=object(raw);UUID id=uuid(item.get("id"));String type=text(item,"accountType");
            if(type.equals("REGISTERED")){
                db.jdbc.update("UPDATE users SET status=?,deleted_at=CASE WHEN ? THEN NULL ELSE now() END,credentials_changed_at=now(),updated_at=now(),version=version+1 WHERE public_id=?",restore?"ACTIVE":"DELETED",restore,id);
                if(!restore)db.jdbc.update("UPDATE refresh_tokens SET revoked_at=now(),revocation_reason='ACCOUNT_ARCHIVED' WHERE user_id=(SELECT id FROM users WHERE public_id=?) AND revoked_at IS NULL",id);
            }
            else if(restore)audit.restoreGuest(actor,id);else audit.deleteGuest(actor,id,reason);
            audit.auditAdministratorAction(actor,restore?"ACCOUNT_RESTORE_APPROVED":"ACCOUNT_ARCHIVE_APPROVED","DIRECTORY_ACCOUNT",id,reason);
        }
    }
    private void lockAccounts(Map<String,Object> payload){
        // Parent locks exclude new child/submission FK references during the irreversible step.
        var sorted=((List<?>)payload.get("accounts")).stream().map(DirectorySupport::object).sorted(Comparator.comparing(x->text(x,"id"))).toList();
        for(var item:sorted){String table=text(item,"accountType").equals("REGISTERED")?"users":"kids_champ_guest_contacts";db.one("SELECT public_id FROM "+table+" WHERE public_id=? FOR UPDATE",uuid(item.get("id")));}
        for(var item:sorted){
            db.rows("SELECT p.id FROM directory_people p WHERE EXISTS(SELECT 1 FROM directory_sources s WHERE s.person_id=p.id AND s.account_type=? AND s.account_id=?) ORDER BY p.id FOR UPDATE",item.get("accountType"),uuid(item.get("id")));
            db.rows("SELECT source_id FROM directory_sources WHERE account_type=? AND account_id=? ORDER BY source_type,source_id FOR UPDATE",item.get("accountType"),uuid(item.get("id")));
        }
    }
    private Map<String,Object> approved(Actor actor,UUID id){
        if(!actor.superAdmin()||!actor.canApprove())throw error(HttpStatus.FORBIDDEN,"A verified Super Admin must complete permanent deletion.");
        var approval=db.one("SELECT * FROM directory_approvals WHERE id=? AND action='ACCOUNT_PURGE' FOR UPDATE",id);
        if(!approval.get("status").equals("APPROVED")||!actor.id().toString().equals(approval.get("approver_id")))throw error(HttpStatus.FORBIDDEN,"Only the separate Super Admin who approved this request can complete it.");
        if(db.count("SELECT count(*) FROM directory_approvals WHERE id=? AND expires_at>now()",id)!=1)throw conflict("The approval expired.");
        var payload=object(approval.get("payload"));lockAccounts(payload);check(payload);return approval;
    }
    @Transactional
    public Object code(Actor actor,UUID id){
        var approval=approved(actor,id);var payload=object(approval.get("payload"));
        var targets=((List<?>)payload.get("accounts")).stream().map(DirectorySupport::object).map(a->new AccountPermanentDeletionService.DeletionTarget(text(a,"accountType"),uuid(a.get("id")))).toList();
        var result=permanent.request(actor.id(),targets);
        payload.put("confirmationId",result.confirmationId().toString());
        db.jdbc.update("UPDATE directory_approvals SET payload=?::jsonb WHERE id=?",json(payload),id);return result;
    }
    @Transactional(noRollbackFor=lk.apluskids.platform.common.error.AuthenticationAttemptException.class)
    public Object purge(Actor actor,UUID id,Map<String,Object> body){
        var approval=approved(actor,id);var payload=object(approval.get("payload"));
        if(!text(payload,"confirmationId").equals(text(body,"confirmationId")))throw invalid("Use the verification code issued for this approval.");
        // Capture linked directory identities and user-owned birthday requests before removing owner/source records.
        Set<UUID> people=new TreeSet<>();
        Set<UUID> ownedBirthdayIds=new TreeSet<>();
        List<String> purgedAccountIds=new ArrayList<>();
        for(Object raw:(List<?>)payload.get("accounts")){
            var a=object(raw);
            UUID accountId=uuid(a.get("id"));
            String accountType=text(a,"accountType");
            purgedAccountIds.add(accountId.toString());
            for(var row:db.rows("SELECT DISTINCT person_id FROM directory_sources WHERE account_type=? AND account_id=?",accountType,accountId))people.add(uuid(row.get("person_id")));
            if("REGISTERED".equals(accountType)){
                for(var row:db.rows("SELECT id FROM birthday_requests WHERE user_id=(SELECT id FROM users WHERE public_id=?)",accountId)){
                    UUID bId=uuid(row.get("id"));
                    ownedBirthdayIds.add(bId);
                    for(var src:db.rows("SELECT DISTINCT person_id FROM directory_sources WHERE source_type='BIRTHDAY' AND source_id=?",bId))people.add(uuid(src.get("person_id")));
                }
            }
        }
        for(UUID survivor:new ArrayList<>(people))for(var row:db.rows("WITH RECURSIVE lineage(id) AS (SELECT ?::uuid UNION SELECT p.id FROM directory_people p JOIN lineage l ON p.merged_into=l.id) SELECT id FROM lineage",survivor))people.add(uuid(row.get("id")));
        for(UUID person:people)db.one("SELECT id FROM directory_people WHERE id=? FOR UPDATE",person);
        // A merge may link two families. Erasing one cannot erase unrelated surviving ownership.
        for(UUID person:people){
            var owners=db.rows("SELECT DISTINCT account_type,account_id FROM directory_sources WHERE person_id=? AND account_id IS NOT NULL",person);
            for(var owner:owners)if(((List<?>)payload.get("accounts")).stream().map(DirectorySupport::object).noneMatch(a->a.get("accountType").equals(owner.get("account_type"))&&a.get("id").equals(owner.get("account_id"))))throw conflict("A directory identity is linked to another family. Resolve that approved identity link before erasing the account.");
        }
        Map<UUID,List<Map<String,Object>>> sourceCopies=new HashMap<>();
        for(UUID person:people)sourceCopies.put(person,db.rows("SELECT source_type,source_id FROM directory_sources WHERE person_id=?",person));
        Object result=permanent.confirm(actor.id(),new AccountPermanentDeletionService.ConfirmDeletionRequest(uuid(body.get("confirmationId")),required(body,"code",6),required(body,"confirmationPhrase",30)));
        for(UUID bId:ownedBirthdayIds)db.jdbc.update("DELETE FROM birthday_requests WHERE id=?",bId);
        for(UUID person:people)eraseDirectory(person,id,sourceCopies.get(person));
        for(String purgedId:purgedAccountIds){
            db.jdbc.update("UPDATE directory_approvals SET payload='{}',reason='Personal data erased under an approved account deletion',decision_reason=NULL,status=CASE WHEN status IN ('PENDING','APPROVED','APPLYING') THEN 'CANCELLED' ELSE status END WHERE id<>? AND action LIKE 'ACCOUNT_%' AND payload::text LIKE ?",id,"%"+purgedId+"%");
        }
        // Do not retain a personal-data copy in the approval journal.
        db.jdbc.update("UPDATE directory_approvals SET status='APPLIED',processed=total,applied_at=now(),payload='{}',result='Permanently deleted. Restricted historical backups remain subject to the documented retention schedule.' WHERE id=?",id);
        return result;
    }
    private void eraseDirectory(UUID person,UUID approval,List<Map<String,Object>> sources){
        for(var source:sources){
            String type=text(source,"source_type");UUID ref=uuid(source.get("source_id"));
            db.jdbc.update("INSERT INTO directory_erasure_tombstones(source_type,source_id,fingerprint,approval_id) SELECT ?,?,(SELECT source_fingerprint FROM imported_child_records WHERE public_id=?),? ON CONFLICT DO NOTHING",type,ref,ref,approval);
            db.jdbc.update("UPDATE directory_revisions SET before_data='{}',after_data='{}',reason='Linked personal data erased under an approved account deletion' WHERE before_data::text LIKE ? OR after_data::text LIKE ?","%"+ref+"%","%"+ref+"%");
            if(type.equals("IMPORTED")){
                db.jdbc.update("UPDATE legacy_contact_import_rows SET raw_cells='{}' WHERE record_id=(SELECT id FROM imported_child_records WHERE public_id=?)",ref);
                db.jdbc.update("UPDATE imported_child_records SET full_name=NULL,birth_date=NULL,birth_month=NULL,birth_day=NULL,recorded_age=NULL,address=NULL,district=NULL,raw_phone=NULL,contact_id=NULL,linked_child_profile_id=NULL,linked_guest_participant_id=NULL,issues='[\"ERASED\"]' WHERE public_id=?",ref);
            }
            if(type.equals("BIRTHDAY"))db.jdbc.update("DELETE FROM birthday_requests WHERE id=?",ref);
        }
        db.jdbc.update("DELETE FROM directory_sources WHERE person_id=?",person);db.jdbc.update("DELETE FROM directory_methods WHERE person_id=?",person);
        db.jdbc.update("DELETE FROM imported_contacts c WHERE NOT EXISTS(SELECT 1 FROM imported_child_records r WHERE r.contact_id=c.id)");
        db.jdbc.update("UPDATE directory_revisions SET before_data='{}',after_data='{}',reason='Personal data erased under an approved account deletion' WHERE person_id=?",person);
        db.jdbc.update("UPDATE directory_approvals SET payload='{}',reason='Personal data erased under an approved account deletion',decision_reason=NULL,status=CASE WHEN status IN ('PENDING','APPROVED','APPLYING') THEN 'CANCELLED' ELSE status END WHERE id IN (SELECT approval_id FROM directory_approval_targets WHERE person_id=?)",person);
        db.jdbc.update("UPDATE directory_approval_targets SET snapshot='{}' WHERE person_id=?",person);
        db.jdbc.update("UPDATE directory_merges SET before_data='{}',after_versions='{}',undone_at=coalesce(undone_at,now()) WHERE jsonb_exists(before_data,?)",person.toString());
        db.jdbc.update("UPDATE directory_people SET full_name='',birth_date=NULL,birth_month=NULL,birth_day=NULL,recorded_age=NULL,address=NULL,country_code=NULL,province_code=NULL,district_code=NULL,place_id=NULL,hometown=NULL,original_district=NULL,state='ERASED',version=version+1,updated_at=now() WHERE id=?",person);
    }
}
