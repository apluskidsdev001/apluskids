package lk.apluskids.platform.directory;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static lk.apluskids.platform.directory.DirectorySupport.*;

@RestController
@RequestMapping("/api/v1/admin/directory")
public class DirectoryAdminController {
    final DirectorySupport db;final DirectoryQueries queries;final DirectoryEdits edits;final DirectoryApprovals approvals;final DirectoryAccountActions accounts;
    public DirectoryAdminController(DirectorySupport db,DirectoryQueries queries,DirectoryEdits edits,DirectoryApprovals approvals,DirectoryAccountActions accounts){this.db=db;this.queries=queries;this.edits=edits;this.approvals=approvals;this.accounts=accounts;}
    @GetMapping("/metadata") public Object metadata(JwtAuthenticationToken auth){return queries.metadata(db.actor(auth));}
    @PostMapping("/query") public Object records(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){db.actor(auth);return queries.records(body);}
    @GetMapping("/records/{id}") public Object detail(JwtAuthenticationToken auth,@PathVariable UUID id){db.actor(auth);return queries.detail(id);}
    @GetMapping("/records/{id}/source-rows") public Object sourceRows(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestParam(defaultValue="0") int page){db.actor(auth);return queries.sourceRows(id,page);}
    @PatchMapping("/records/{id}") public Object edit(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestBody Map<String,Object> body){return edits.edit(db.actor(auth),id,body);}
    @PostMapping("/analytics") public Object analytics(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){db.actor(auth);return queries.analytics(body);}
    @PostMapping("/duplicates/shared") public Object shared(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){db.actor(auth);return queries.shared(body);}
    @PostMapping("/duplicates/candidates") public Object candidates(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){db.actor(auth);return queries.candidates(body);}
    @PostMapping("/duplicates/dismiss") @Transactional public Object dismiss(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){
        var actor=db.actor(auth);var ids=DirectoryApprovals.ids(body.get("ids"),2);if(ids.size()!=2)throw invalid("Choose two records to dismiss.");
        var first=db.one("SELECT version FROM directory_people WHERE id=? FOR UPDATE",ids.get(0));var second=db.one("SELECT version FROM directory_people WHERE id=? FOR UPDATE",ids.get(1));
        db.jdbc.update("INSERT INTO directory_duplicate_dismissals(first_id,second_id,first_version,second_version,actor_id,reason) VALUES(?,?,?,?,?,?) ON CONFLICT(first_id,second_id) DO UPDATE SET first_version=excluded.first_version,second_version=excluded.second_version,actor_id=excluded.actor_id,reason=excluded.reason,created_at=now()",ids.get(0),ids.get(1),first.get("version"),second.get("version"),actor.id(),required(body,"reason",1000));return Map.of("dismissed",true);
    }
    @PostMapping("/selections") public Object selection(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){return approvals.selection(db.actor(auth),body);}
    @PostMapping("/approvals") public Object request(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){return approvals.request(db.actor(auth),body);}
    @GetMapping("/approvals") public Object requests(JwtAuthenticationToken auth){db.actor(auth);return approvals.list();}
    @GetMapping("/approvals/{id}") public Object request(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestParam(defaultValue="0") int page){db.actor(auth);return approvals.detail(id,page);}
    @PostMapping("/approvals/{id}/decision") public Object decide(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestBody Map<String,Object> body){return approvals.decide(db.actor(auth),id,body);}
    @PostMapping("/approvals/{id}/deletion-code") public Object code(JwtAuthenticationToken auth,@PathVariable UUID id){return accounts.code(db.actor(auth),id);}
    @PostMapping("/approvals/{id}/permanent-delete") public Object purge(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestBody Map<String,Object> body){return accounts.purge(db.actor(auth),id,body);}
    @PostMapping("/saved-views") public Object saveView(JwtAuthenticationToken auth,@RequestBody Map<String,Object> body){var actor=db.actor(auth);var filters=object(body.get("filters"));DirectoryFilters.from(filters);return db.one("INSERT INTO directory_saved_views(user_id,name,filters) VALUES(?,?,?::jsonb) ON CONFLICT(user_id,name) DO UPDATE SET filters=excluded.filters RETURNING id,name,filters",actor.id(),required(body,"name",80),json(filters));}
    @DeleteMapping("/saved-views/{id}") public void deleteView(JwtAuthenticationToken auth,@PathVariable UUID id){db.jdbc.update("DELETE FROM directory_saved_views WHERE user_id=? AND id=?",db.actor(auth).id(),id);}
    @GetMapping("/saved-views/{id}") public Object savedView(JwtAuthenticationToken auth,@PathVariable UUID id){db.actor(auth);return db.one("SELECT id,name,filters FROM directory_saved_views WHERE id=?",id);}
    @GetMapping("/approvers") public Object approvers(JwtAuthenticationToken auth){if(!db.actor(auth).superAdmin())throw error(HttpStatus.FORBIDDEN,"Super Admin access is required.");return db.rows("SELECT u.public_id id,u.account_holder_name name,u.email,EXISTS(SELECT 1 FROM directory_approvers a WHERE a.user_id=u.public_id) designated,bool_or(r.name='ROLE_SUPER_ADMIN') super_admin FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.status='ACTIVE' AND r.name IN ('ROLE_ADMIN','ROLE_SUPER_ADMIN') GROUP BY u.id ORDER BY u.account_holder_name");}
    @PutMapping("/approvers/{id}") public void setApprover(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestBody Map<String,Object> body){var actor=db.actor(auth);if(!actor.superAdmin()||!actor.canApprove())throw error(HttpStatus.FORBIDDEN,"Verified Super Admin access is required.");db.actor(id);if(Boolean.TRUE.equals(body.get("enabled")))db.jdbc.update("INSERT INTO directory_approvers(user_id,assigned_by) VALUES(?,?) ON CONFLICT DO NOTHING",id,actor.id());else db.jdbc.update("DELETE FROM directory_approvers WHERE user_id=?",id);}
}
