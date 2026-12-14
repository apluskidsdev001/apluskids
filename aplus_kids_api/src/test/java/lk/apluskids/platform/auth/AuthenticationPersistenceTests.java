package lk.apluskids.platform.auth;
import static org.junit.jupiter.api.Assertions.*;
import java.time.*;
import java.util.*;
import lk.apluskids.platform.auth.dto.*;
import lk.apluskids.platform.auth.verification.*;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.FinalTestIsolation;
import lk.apluskids.platform.user.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
class AuthenticationPersistenceTests {
 @Autowired AuthService auth;
 @Autowired lk.apluskids.platform.security.SecurityAttemptBudget budget;
 @Autowired UserRepository users;
 @Autowired PasswordResetTokenRepository resets;
 @Autowired SecureTokenService tokens;
 @Autowired PasswordEncoder encoder;
 @Autowired JdbcTemplate jdbc;
 @Autowired lk.apluskids.platform.common.MediaCleanupService cleanup;
 @org.springframework.beans.factory.annotation.Value("${aplus.kids-champ.storage-path}") String mediaRoot;
 @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;
 UserEntity user;
 String password;
 @BeforeEach void fixture() throws Exception {
  try(var connection=Objects.requireNonNull(jdbc.getDataSource()).getConnection()) {
   assertTrue(connection.getMetaData().getURL().endsWith("/stabilization_security"),"Dedicated disposable database required");
  }
  password=UUID.randomUUID()+"aA9!";
  user=new UserEntity();user.setAccountHolderName("Security fixture");user.setEmail(UUID.randomUUID()+"@example.test");
  user.setPhoneE164("+9477"+String.format("%07d",Math.floorMod(UUID.randomUUID().hashCode(),10000000)));
  user.setPasswordHash(encoder.encode(password));user.setStatus(AccountStatus.ACTIVE);user.setEmailVerifiedAt(Instant.now());
  user=users.saveAndFlush(user);
 }
 @Test void wrongOtpAttemptsCommitAndRevokeTheToken() {
  var token=new PasswordResetTokenEntity();token.setUser(user);token.setResetMethod(PasswordResetMethod.OTP);
  token.setTokenHash(tokens.hash(user.getPublicId()+":PASSWORD_RESET:123456"));token.setIssuedAt(Instant.now());token.setExpiresAt(Instant.now().plusSeconds(600));
  token=resets.saveAndFlush(token);
  for(int attempt=1;attempt<=5;attempt++) {
   assertThrows(ApiException.class,()->auth.verifyPasswordResetCode(new VerifyPasswordResetCodeRequest(user.getEmail(),"000000")));
   assertEquals(attempt,resets.findById(token.getId()).orElseThrow().getFailedAttempts());
  }
  assertNotNull(resets.findById(token.getId()).orElseThrow().getRevokedAt());
  assertThrows(ApiException.class,()->auth.verifyPasswordResetCode(new VerifyPasswordResetCodeRequest(user.getEmail(),"123456")));
 }
 @Test void refreshIsSingleUseAndExpiredTokensAreRejected() {
  String original=auth.login(new LoginRequest(user.getEmail(),password,false)).refreshToken();
  var successor=auth.refresh(original);
  assertNotEquals(original,successor.refreshToken());
  assertThrows(ApiException.class,()->auth.refresh(original));
  jdbc.update("update refresh_tokens set issued_at=?, expires_at=? where token_hash=?",java.sql.Timestamp.from(Instant.now().minusSeconds(60)),java.sql.Timestamp.from(Instant.now().minusSeconds(5)),tokens.hash(successor.refreshToken()));
  assertThrows(ApiException.class,()->auth.refresh(successor.refreshToken()));
 }
 @Test void simultaneousRefreshCreatesExactlyOneSuccessor() throws Exception {
  String original=auth.login(new LoginRequest(user.getEmail(),password,false)).refreshToken();
  var barrier=new java.util.concurrent.CyclicBarrier(2);
  try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
   java.util.concurrent.Callable<Boolean> refresh=()->{barrier.await(10,java.util.concurrent.TimeUnit.SECONDS);try{auth.refresh(original);return true;}catch(ApiException rejected){return false;}};
   var first=pool.submit(refresh);var second=pool.submit(refresh);
   assertNotEquals(first.get(20,java.util.concurrent.TimeUnit.SECONDS),second.get(20,java.util.concurrent.TimeUnit.SECONDS));
   assertEquals(1,jdbc.queryForObject("select count(*) from refresh_tokens where user_id=? and revoked_at is null",Integer.class,user.getId()));
  }
 }
 @Test void lockedAccountReturnsSameErrorForCorrectAndWrongPasswords() {
  for(int i=0;i<5;i++)assertThrows(ApiException.class,()->auth.login(new LoginRequest(user.getEmail(),"wrong",false)));
  assertNotNull(users.findById(user.getId()).orElseThrow().getLockedUntil());
  var wrong=assertThrows(ApiException.class,()->auth.login(new LoginRequest(user.getEmail(),"wrong",false)));
  var correct=assertThrows(ApiException.class,()->auth.login(new LoginRequest(user.getEmail(),password,false)));
  assertEquals("ACCOUNT_TEMPORARILY_LOCKED",wrong.getCode());assertEquals(wrong.getCode(),correct.getCode());
  assertEquals(5,users.findById(user.getId()).orElseThrow().getFailedLoginCount());
 }
 @Test void attemptBudgetSurvivesCallerRollbackAndCapsConcurrentRequests() throws Exception {
  var tx=new org.springframework.transaction.support.TransactionTemplate(transactionManager);
  assertThrows(IllegalStateException.class,()->tx.execute(status->{budget.attempt(user.getPublicId(),"ROLLBACK_TEST");throw new IllegalStateException("test rollback");}));
  assertEquals(1,jdbc.queryForObject("select attempts from security_attempt_budgets where user_public_id=? and purpose='ROLLBACK_TEST'",Integer.class,user.getPublicId()));
  try(var pool=java.util.concurrent.Executors.newFixedThreadPool(8)) {
   var tasks=new java.util.ArrayList<java.util.concurrent.Callable<Boolean>>();
   for(int i=0;i<12;i++)tasks.add(()->{try{budget.attempt(user.getPublicId(),"CONCURRENT_TEST");return true;}catch(ApiException expected){return false;}});
   long accepted=0;for(var result:pool.invokeAll(tasks))if(result.get())accepted++;
   assertEquals(5,accepted);
  }
 }
 @Test void mediaCleanupRollsBackWithDatabaseAndRetriesCommittedFailure() throws Exception {
  var root=java.nio.file.Path.of(mediaRoot);java.nio.file.Files.createDirectories(root);
  String filename="cleanup-"+UUID.randomUUID()+".png";var file=root.resolve(filename);java.nio.file.Files.writeString(file,"synthetic test bytes");
  var tx=new org.springframework.transaction.support.TransactionTemplate(transactionManager);
  assertThrows(IllegalStateException.class,()->tx.execute(status->{cleanup.enqueue("kids",filename);throw new IllegalStateException("rollback");}));
  cleanup.processPending();assertTrue(java.nio.file.Files.exists(file));
  cleanup.enqueue("kids",filename);java.nio.file.Files.delete(file);java.nio.file.Files.createDirectory(file);var blocker=file.resolve("blocker");java.nio.file.Files.writeString(blocker,"test");
  cleanup.processPending();assertEquals(1,jdbc.queryForObject("select attempts from media_cleanup_jobs where filename=?",Integer.class,filename));
  java.nio.file.Files.delete(blocker);java.nio.file.Files.delete(file);java.nio.file.Files.writeString(file,"synthetic test bytes");
  cleanup.processPending();assertFalse(java.nio.file.Files.exists(file));assertEquals(0,jdbc.queryForObject("select count(*) from media_cleanup_jobs where filename=?",Integer.class,filename));
 }
}
