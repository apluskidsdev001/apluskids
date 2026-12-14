package lk.apluskids.platform.common;
import java.nio.file.*;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;
@Service
public class MediaCleanupService {
 public static final int MAX_ATTEMPTS = 10;
 private static final Duration TOKEN_RETENTION = Duration.ofDays(7);
 private static final Logger log = LoggerFactory.getLogger(MediaCleanupService.class);
 private final JdbcTemplate jdbc;
 private final Map<String,Path> roots;
 public MediaCleanupService(JdbcTemplate jdbc,
 @Value("${aplus.kids-champ.storage-path:./data/kids-champ}") String kids,
 @Value("${aplus.advertisements.storage-path:./data/advertisements}") String ads,
 @Value("${aplus.special-events.storage-path:./data/special-events}") String events) {
  this.jdbc=jdbc;roots=Map.of("kids",Path.of(kids).toAbsolutePath().normalize(),"ads",Path.of(ads).toAbsolutePath().normalize(),"events",Path.of(events).toAbsolutePath().normalize());
 }
 private Path path(String scope,String name){
  Path root=Objects.requireNonNull(roots.get(scope));Path target=root.resolve(name).toAbsolutePath().normalize();
  if(target.equals(root)||!target.startsWith(root))throw new IllegalArgumentException("Invalid media cleanup path");
  return target;
 }
 /** Queue joins the caller's transaction; workers cannot see it until commit. */
 @Transactional
 public void enqueue(String scope,String name){
  if(name==null||name.isBlank())return;
  Path target=path(scope,name);
  jdbc.update("insert into media_cleanup_jobs(storage_scope,filename) values (?,?) on conflict do nothing",scope,roots.get(scope).relativize(target).toString());
 }
 public void removeNewFileOnRollback(String scope,String name){
  Path target=path(scope,name);
  TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
   @Override public void afterCompletion(int status){if(status!=STATUS_COMMITTED)try{Files.deleteIfExists(target);}catch(java.io.IOException error){log.warn("New media rollback cleanup failed; scope={}",scope);}}
  });
 }
 @Scheduled(fixedDelay=60000)
 @Transactional
 public void processPending(){
  var jobs=jdbc.queryForList(
   "select id,storage_scope,filename,attempts from media_cleanup_jobs where attempts < ? order by attempts asc, id asc limit 100 for update skip locked",
   MAX_ATTEMPTS
  );
  for(var job:jobs)try{
   Path target=path((String)job.get("storage_scope"),(String)job.get("filename"));
   Files.deleteIfExists(target);jdbc.update("delete from media_cleanup_jobs where id=?",job.get("id"));
  }catch(java.io.IOException|IllegalArgumentException error){
   int nextAttempts=((Number)job.get("attempts")).intValue()+1;
   jdbc.update("update media_cleanup_jobs set attempts=? where id=?",nextAttempts,job.get("id"));
   if(nextAttempts>=MAX_ATTEMPTS){
    log.warn("Media cleanup job id={} reached max attempts ({}) for scope={}",job.get("id"),MAX_ATTEMPTS,job.get("storage_scope"));
   }
  }
 }
 @Scheduled(fixedDelay=21600000, initialDelay=300000)
 @Transactional
 public int purgeExpiredTokens(){
  return purgeExpiredTokens(Instant.now().minus(TOKEN_RETENTION));
 }
 @Transactional
 public int purgeExpiredTokens(Instant cutoff){
  Timestamp ts = Timestamp.from(cutoff);
  int deleted = 0;
  deleted += jdbc.update("delete from refresh_tokens where expires_at < ? or (revoked_at is not null and revoked_at < ?)", ts, ts);
  deleted += jdbc.update("delete from email_verification_tokens where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)", ts, ts, ts);
  deleted += jdbc.update("delete from password_reset_tokens where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)", ts, ts, ts);
  deleted += jdbc.update("delete from profile_action_codes where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)", ts, ts, ts);
  deleted += jdbc.update("delete from account_deletion_confirmations where expires_at < ? or (consumed_at is not null and consumed_at < ?) or (revoked_at is not null and revoked_at < ?)", ts, ts, ts);
  deleted += jdbc.update("delete from security_attempt_budgets where window_started_at < ?", ts);
  return deleted;
 }
}
