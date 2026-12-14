package lk.apluskids.platform.kidschamp;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.*;
import java.util.*;
import java.nio.file.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.mock.web.MockMultipartFile;
import lk.apluskids.platform.user.*;
@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
class CommittedZipLifecycleTests {
 @Autowired KidsChampAdminService admin;
 @Autowired KidsChampService service;
 @Autowired KidsChampSubmissionRepository submissions;
 @Autowired KidsChampBatchRepository batches;
 @Autowired UserRepository users;
 @Autowired JdbcTemplate jdbc;
 @Autowired PlatformTransactionManager manager;
 @MockitoSpyBean KidsChampStorage storage;
 @Test void downloadCleanupFailureRetryAndBinPurgeAcrossRealCommits() throws Exception {
   try(var c=Objects.requireNonNull(jdbc.getDataSource()).getConnection()){assertTrue(c.getMetaData().getURL().endsWith("/final_lifecycle"),"Use dedicated disposable database final_lifecycle");}
   var tx=new TransactionTemplate(manager);
   UUID actor=tx.execute(status->{var u=new UserEntity();u.setAccountHolderName("Lifecycle fixture");u.setEmail(UUID.randomUUID()+"@example.test");u.setPhoneE164("+9477"+String.format("%07d",Math.abs(UUID.randomUUID().hashCode())%10000000));u.setPasswordHash("test-only");u.setStatus(AccountStatus.ACTIVE);return users.saveAndFlush(u).getPublicId();});
   var result=service.submit(null,null,"Lifecycle child",LocalDate.now().minusYears(8),"Parent",null,"0773214567","LK","Western","Colombo","Drawing",null,null,true,false,new MockMultipartFile("photo","drawing.png","image/png",LegacyKidsChampFixtures.fixturePng()));
   tx.executeWithoutResult(status->submissions.findByPublicId(result.id()).orElseThrow().review(ReviewStatus.APPROVED,null,users.findByPublicId(actor).orElseThrow()));
   var batch=admin.createSelectedBatch(actor,List.of(result.id()),"Commit lifecycle test");
   var download=admin.download(actor,batch.id());
   assertNull(admin.batches().stream().filter(b->b.id().equals(batch.id())).findFirst().orElseThrow().firstDownloadedAt());
   assertTrue(Files.exists(download.path()));admin.completeDownload(download);admin.releaseDownload(download);assertFalse(Files.exists(download.path()));
   String archive=tx.execute(status->batches.findByPublicId(batch.id()).orElseThrow().getArchivePath());
   doReturn(false).when(storage).deletePathBestEffort(archive);
   admin.deleteBatch(actor,batch.id());
   var pending=admin.batches().stream().filter(b->b.id().equals(batch.id())).findFirst().orElseThrow();assertTrue(pending.cleanupPending());assertTrue(pending.cleanupFailureCount()>0);assertTrue(Files.exists(Path.of(archive)));
   doCallRealMethod().when(storage).deletePathBestEffort(archive);
   admin.retryBatchCleanup(batch.id(),actor,"Retry test");
   assertFalse(Files.exists(Path.of(archive)));assertFalse(admin.batches().stream().filter(b->b.id().equals(batch.id())).findFirst().orElseThrow().cleanupPending());
   admin.clearBatchBin(actor,List.of(batch.id()));assertTrue(admin.batches().stream().noneMatch(b->b.id().equals(batch.id())));
 }
}
