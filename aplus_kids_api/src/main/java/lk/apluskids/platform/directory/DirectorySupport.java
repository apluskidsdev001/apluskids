package lk.apluskids.platform.directory;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

@Component
public class DirectorySupport {
    public static final ZoneId ZONE = ZoneId.of("Asia/Colombo");
    private static final ObjectMapper JSON = new ObjectMapper();
    final JdbcTemplate jdbc;
    public DirectorySupport(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    public record Actor(UUID id, String name, boolean superAdmin, boolean canApprove) {}
    public Actor actor(JwtAuthenticationToken auth) {
        if(auth==null) throw error(HttpStatus.FORBIDDEN,"Administrator access is required.");
        UUID id;
        try { id=UUID.fromString(auth.getToken().getSubject()); } catch(Exception e) { throw error(HttpStatus.FORBIDDEN,"Administrator access is required."); }
        return actor(id);
    }
    public Actor actor(UUID id) {
        var rows=jdbc.queryForList("""
            SELECT u.account_holder_name,u.email_verified_at,
              bool_or(r.name='ROLE_SUPER_ADMIN') super_admin,
              (bool_or(r.name='ROLE_SUPER_ADMIN') OR EXISTS(SELECT 1 FROM directory_approvers a WHERE a.user_id=u.public_id)) can_approve
            FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
            WHERE u.public_id=? AND u.status='ACTIVE' AND u.deleted_at IS NULL AND r.name IN ('ROLE_ADMIN','ROLE_SUPER_ADMIN')
              AND NOT EXISTS(SELECT 1 FROM administrator_memberships m WHERE m.user_id=u.id AND m.status<>'ACTIVE')
            GROUP BY u.id
            """, id);
        if(rows.isEmpty()) throw error(HttpStatus.FORBIDDEN,"An active administrator account is required.");
        var row=rows.getFirst();
        return new Actor(id,(String)row.get("account_holder_name"),(boolean)row.get("super_admin"),row.get("email_verified_at")!=null && (boolean)row.get("can_approve"));
    }
    public List<Map<String,Object>> rows(String sql,Object... args) { return jdbc.queryForList(sql,args).stream().map(DirectorySupport::plain).toList(); }
    public Map<String,Object> one(String sql,Object...args) { var values=rows(sql,args); if(values.isEmpty()) throw error(HttpStatus.NOT_FOUND,"This record no longer exists. Refresh the page."); return values.getFirst(); }
    public long count(String sql,Object...args) { return Objects.requireNonNull(jdbc.queryForObject(sql,Long.class,args)); }
    public static Map<String,Object> plain(Map<String,Object> row) {
        Map<String,Object> result=new LinkedHashMap<>();
        row.forEach((key,value)->{
            if(value==null || value instanceof Number || value instanceof Boolean || value instanceof String) result.put(key,value);
            else if(value instanceof java.sql.Timestamp date) result.put(key,date.toInstant().toString());
            else if(value instanceof java.sql.Date date) result.put(key,date.toLocalDate().toString());
            else if(value.getClass().getSimpleName().equals("PGobject")) result.put(key,parse(value.toString()));
            else result.put(key,value.toString());
        }); return result;
    }
    public static Object parse(String value) { try { return JSON.readValue(value,Object.class); } catch(Exception e) { throw new IllegalStateException("Invalid stored directory JSON",e); } }
    public static Map<String,Object> object(Object value) {
        if(value==null)return new LinkedHashMap<>();
        try { return JSON.convertValue(value,new TypeReference<Map<String,Object>>(){}); }
        catch(IllegalArgumentException e) { throw invalid("Invalid directory request object."); }
    }
    public static String json(Object value) { try { return JSON.writeValueAsString(value); } catch(Exception e) { throw new IllegalArgumentException("Invalid directory payload",e); } }
    public static String text(Map<String,?> body,String field) { Object value=body==null?null:body.get(field); return value==null?"":value.toString().trim(); }
    public static String required(Map<String,?> body,String field,int max) { String value=text(body,field); if(value.isBlank()||value.length()>max) throw invalid("Provide "+field+" (up to "+max+" characters)."); return value; }
    public static UUID uuid(Object value) { try { return UUID.fromString(Objects.toString(value,"")); } catch(Exception e) { throw invalid("A valid record reference is required."); } }
    public static int integer(Map<String,?> body,String field,int fallback,int min,int max) { String value=text(body,field); if(value.isEmpty())return fallback; try { int n=Integer.parseInt(value); if(n<min||n>max)throw new IllegalArgumentException();return n; } catch(Exception e){throw invalid("Choose a valid "+field+".");} }
    public static ApiException invalid(String message) { return error(HttpStatus.BAD_REQUEST,message); }
    public static ApiException conflict(String message) { return error(HttpStatus.CONFLICT,message); }
    public static ApiException error(HttpStatus status,String message) { return new ApiException(status,"DIRECTORY_"+status.name(),message); }
}
