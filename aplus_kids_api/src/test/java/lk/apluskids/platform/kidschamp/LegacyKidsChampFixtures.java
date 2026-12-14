package lk.apluskids.platform.kidschamp;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import lk.apluskids.platform.user.*;
import lk.apluskids.platform.child.*;
import lk.apluskids.platform.role.*;
/** Deterministic test-only fixtures; each inheriting test rolls them back. */
abstract class LegacyKidsChampFixtures {
 @Autowired org.springframework.jdbc.core.JdbcTemplate fixtureJdbc;
 @Autowired UserRepository fixtureUsers;
 @Autowired RoleRepository fixtureRoles;
 @Autowired ChildProfileRepository fixtureChildren;
 @Autowired KidsChampService fixtureService;
 @Autowired KidsChampSubmissionRepository fixtureSubmissions;
 @BeforeEach void createIsolatedFixtures(){
   var actor=new UserEntity();actor.setAccountHolderName("Fixture Admin");actor.setEmail("demo.parent1@apluskids.test");actor.setPhoneE164("+94779999999");actor.setPasswordHash("unusable-test-only");actor.setStatus(AccountStatus.ACTIVE);actor.setEmailVerifiedAt(Instant.now());actor.replaceRoles(Set.of(fixtureRoles.findByName("ROLE_SUPER_ADMIN").orElseThrow()));fixtureUsers.saveAndFlush(actor);
   var child=new ChildProfileEntity();child.setUser(actor);child.setFullName("Fixture Child");child.setDateOfBirth(LocalDate.now().minusYears(8));child.setGender(Gender.BOY);child.setCountryCode("LK");child.setProvince("Western");child.setHometown("Colombo");fixtureChildren.saveAndFlush(child);
   for(int i=1;i<=105;i++)submitFixture("Bulk Sample Child "+i,"+94770000001");
   var demo=submitFixture("DEMO Child","+94771100001");fixtureJdbc.update("update kids_champ_submissions set tracking_code=? where public_id=?","DEMO-00001",demo.id());fixtureSubmissions.findByPublicId(demo.id()).orElseThrow().setTrackingCode("DEMO-00001");fixtureSubmissions.flush();
 }
 private KidsChampResponse submitFixture(String name,String phone){return fixtureService.submit(null,null,name,LocalDate.now().minusYears(8),"Fixture Guardian","fixture@example.test",phone,"LK","Western","Colombo","Drawing",null,null,true,true,new MockMultipartFile("photo","fixture.png","image/png",fixturePng()));}
 static byte[] fixturePng(){try{var bytes=new java.io.ByteArrayOutputStream();javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(2,2,java.awt.image.BufferedImage.TYPE_INT_RGB),"png",bytes);return bytes.toByteArray();}catch(java.io.IOException exception){throw new AssertionError(exception);}}
}
