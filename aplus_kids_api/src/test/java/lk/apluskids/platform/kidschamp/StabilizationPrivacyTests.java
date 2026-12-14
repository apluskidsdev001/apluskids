package lk.apluskids.platform.kidschamp;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Transactional;
import lk.apluskids.platform.common.error.ApiException;
@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
@Transactional
class StabilizationPrivacyTests extends LegacyKidsChampFixtures {
 @Autowired KidsChampService service;
 @Autowired KidsChampSubmissionRepository submissions;
 @Autowired KidsChampAdminService admin;
 @Test void publicTrackingReturnsStatusWithoutChildIdentity(){
  var result=service.track("DEMO-00001");assertNull(result.id());assertNull(result.childId());assertNull(result.childName());assertNull(result.dateOfBirth());assertNull(result.workTitle());assertNull(result.rejectionReason());assertNotNull(result.reviewStatus());
 }
 @Test void deletedSubmissionCannotBeTracked(){
  var item=submissions.findByTrackingCodeIgnoreCase("DEMO-00001").orElseThrow();
  admin.deleteSubmission(fixtureUsers.findByEmailIgnoreCase("demo.parent1@apluskids.test").orElseThrow().getPublicId(),item.getPublicId());
  assertThrows(ApiException.class,()->service.track("DEMO-00001"));
 }
}
