package lk.apluskids.platform.adminmanagement;
import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import java.util.concurrent.*;
import lk.apluskids.platform.user.*;
import lk.apluskids.platform.role.*;
import lk.apluskids.platform.kidschamp.FinalTestIsolation;
import lk.apluskids.platform.common.error.ApiException;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.event.*;

@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
@RecordApplicationEvents
class SuperAdminBootstrapTests {
 @Autowired SuperAdminBootstrapService bootstrap;
 @Autowired AdministratorManagementService administrators;
 @Autowired UserRepository users;
 @Autowired RoleRepository roles;
 @Autowired AdministratorMembershipRepository memberships;
 @Autowired JdbcTemplate jdbc;
 @Autowired PasswordEncoder encoder;
 @Autowired ApplicationEvents events;
 private final String email="bootstrap-test@example.test";
 private String password;
 private boolean isolatedDatabaseConfirmed;
 @BeforeEach void guardAndReset() throws Exception {
   try(var connection=Objects.requireNonNull(jdbc.getDataSource()).getConnection()){
     assertTrue(connection.getMetaData().getURL().endsWith("/final_bootstrap"),"Use the dedicated final_bootstrap disposable database only");
   }
   isolatedDatabaseConfirmed=true;reset();password=UUID.randomUUID()+"aA9!";
 }
 @AfterEach void cleanup(){if(isolatedDatabaseConfirmed)reset();}
 void reset(){
   jdbc.update("delete from email_verification_tokens where user_id in (select id from users where email='bootstrap-test@example.test')");
   jdbc.update("delete from kids_champ_audit_log where actor_user_id in (select id from users where email='bootstrap-test@example.test')");
   jdbc.update("delete from users where email='bootstrap-test@example.test'");
   jdbc.update("update super_admin_bootstrap set user_id=null,initialized_at=null where id=1");
 }
 SuperAdminBootstrapService.Result start(){return bootstrap.initialize(true,email,"Installation Admin","+94770012345",password);}
 @Test void disabledDoesNothing(){assertEquals(SuperAdminBootstrapService.Result.DISABLED,bootstrap.initialize(false,null,null,null,null));assertFalse(users.existsByEmailIgnoreCase(email));}
 @Test void missingSecretFailsWithoutCreatingAccount(){password=null;assertThrows(IllegalStateException.class,this::start);assertFalse(users.existsByEmailIgnoreCase(email));}
 @Test void initializationIsOneTimeAndRequiresVerificationAndDifferentPassword(){
   assertEquals(SuperAdminBootstrapService.Result.INVITATION_CREATED,start());
   var pending=users.findByEmailIgnoreCase(email).orElseThrow();String original=pending.getPasswordHash();
   assertTrue(encoder.matches(password,original));assertTrue(pending.isBootstrapPending());assertTrue(pending.getRoles().isEmpty());assertNull(pending.getEmailVerifiedAt());assertEquals(AccountStatus.PENDING_VERIFICATION,pending.getStatus());
   assertEquals(SuperAdminBootstrapService.Result.ALREADY_INITIALIZED,start());assertEquals(original,users.findByEmailIgnoreCase(email).orElseThrow().getPasswordHash());
   assertThrows(IllegalStateException.class,()->bootstrap.initialize(true,"conflicting@example.test","Other Admin","+94770012346",password));
   String code=events.stream(AdminInvitationEmailRequested.class).findFirst().orElseThrow().code();
   assertThrows(ApiException.class,()->administrators.accept(new AdministratorManagementService.AcceptAdministratorInvitationRequest(email,code.equals("000000")?"111111":"000000",password,password)));
   assertThrows(ApiException.class,()->administrators.accept(new AdministratorManagementService.AcceptAdministratorInvitationRequest(email,code,password,password)));
   String replacement=UUID.randomUUID()+"bB8!";
   administrators.accept(new AdministratorManagementService.AcceptAdministratorInvitationRequest(email,code,replacement,replacement));
   var active=users.findByEmailIgnoreCase(email).orElseThrow();assertFalse(active.isBootstrapPending());assertNotNull(active.getEmailVerifiedAt());assertTrue(encoder.matches(replacement,active.getPasswordHash()));assertTrue(active.getRoles().stream().anyMatch(r->r.getName().equals("ROLE_SUPER_ADMIN")));
   assertEquals(AdministratorMembershipStatus.ACTIVE,memberships.findByUserPublicId(active.getPublicId()).orElseThrow().getStatus());
   assertEquals(SuperAdminBootstrapService.Result.ALREADY_INITIALIZED,start());
 }
 @Test void existingOrdinaryIdentityCannotBePromoted(){
   UserEntity user=new UserEntity();user.setAccountHolderName("Existing ordinary");user.setEmail(email);user.setPhoneE164("+94770012345");user.setPasswordHash(encoder.encode(password));user.setStatus(AccountStatus.PENDING_VERIFICATION);users.saveAndFlush(user);
   assertThrows(IllegalStateException.class,this::start);assertTrue(users.findByEmailIgnoreCase(email).orElseThrow().getRoles().isEmpty());assertTrue(memberships.findByUserPublicId(user.getPublicId()).isEmpty());
 }
 @Test void existingSuperAdminIsPreserved(){
   UserEntity user=new UserEntity();user.setAccountHolderName("Existing admin");user.setEmail(email);user.setPhoneE164("+94770012345");user.setPasswordHash(encoder.encode(password));user.setStatus(AccountStatus.ACTIVE);user.replaceRoles(Set.of(roles.findByName("ROLE_SUPER_ADMIN").orElseThrow()));users.saveAndFlush(user);
   var membership=new AdministratorMembershipEntity();membership.setUser(user);membership.setRole(AdministratorRole.SUPER_ADMIN);membership.setStatus(AdministratorMembershipStatus.ACTIVE);memberships.saveAndFlush(membership);
   assertEquals(SuperAdminBootstrapService.Result.EXISTING_SUPER_ADMIN,start());assertEquals(user.getPasswordHash(),users.findByEmailIgnoreCase(email).orElseThrow().getPasswordHash());
 }
 @Test void concurrentInitializationCreatesExactlyOneAccount() throws Exception {
   try(var executor=Executors.newFixedThreadPool(2)){
     var gate=new CountDownLatch(1);Callable<SuperAdminBootstrapService.Result> task=()->{gate.await();return start();};
     var first=executor.submit(task);var second=executor.submit(task);gate.countDown();
     var results=List.of(first.get(20,TimeUnit.SECONDS),second.get(20,TimeUnit.SECONDS));
     assertEquals(1,results.stream().filter(r->r==SuperAdminBootstrapService.Result.INVITATION_CREATED).count());
     assertEquals(1,results.stream().filter(r->r==SuperAdminBootstrapService.Result.ALREADY_INITIALIZED).count());
   }
   assertEquals(1,jdbc.queryForObject("select count(*) from users where email=?",Integer.class,email));
 }
}
