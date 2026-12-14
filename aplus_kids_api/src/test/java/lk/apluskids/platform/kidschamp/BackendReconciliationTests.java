package lk.apluskids.platform.kidschamp;

import static org.junit.jupiter.api.Assertions.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.*;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.annotation.Transactional;
import org.flywaydb.core.Flyway;
import lk.apluskids.platform.user.*;
import lk.apluskids.platform.common.error.ApiException;

@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Transactional
class BackendReconciliationTests {
    @TestConfiguration static class Isolation {
        @Bean static BeanFactoryPostProcessor disableScheduling() {
            return factory -> {
                var registry=(BeanDefinitionRegistry)factory;
                String name="org.springframework.context.annotation.internalScheduledAnnotationProcessor";
                if(registry.containsBeanDefinition(name)) registry.removeBeanDefinition(name);
            };
        }
    }
    @MockitoBean JavaMailSender mail;
    @MockitoBean KidsChampZipProcessingListener zipListener;
    @MockitoBean WhatsAppCloudDelivery delivery;
    @Autowired KidsChampService service;
    @Autowired KidsChampAdminService admin;
    @Autowired KidsChampSubmissionRepository submissions;
    @Autowired KidsChampGuestParticipantRepository participants;
    @Autowired UserRepository users;
    @Autowired Flyway flyway;
    @Autowired lk.apluskids.platform.role.RoleRepository roles;
    @Autowired lk.apluskids.platform.security.JwtTokenService tokens;
    @Autowired org.springframework.web.context.WebApplicationContext context;
    @Autowired KidsChampSettingsRepository settings;
    @Autowired KidsChampStorage storage;
    @Autowired KidsChampBatchRepository batches;
    @Autowired lk.apluskids.platform.child.ChildProfileRepository children;
    @Autowired lk.apluskids.platform.advertisement.AdvertisementService advertisements;
    UserEntity actor;
    org.springframework.test.web.servlet.MockMvc mvc;

    @BeforeEach void actor(){
        actor=new UserEntity();actor.setAccountHolderName("Reconciliation tester");
        actor.setEmail(UUID.randomUUID()+"@example.test");actor.setPhoneE164("+94770000001");
        actor.setPasswordHash("test-only");actor.setStatus(AccountStatus.ACTIVE);actor=users.saveAndFlush(actor);
        mvc=org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(context).apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity()).build();
    }
    MockMultipartFile png() throws Exception {
        var out=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(2,2,BufferedImage.TYPE_INT_RGB),"png",out);
        return new MockMultipartFile("photo","test.png","image/png",out.toByteArray());
    }
    KidsChampResponse submit(String child,String phone) throws Exception {
        return service.submit(null,null,child,LocalDate.now().minusYears(8),"Parent","owner@example.test",phone,"LK","Western","Colombo","Drawing","Test",null,true,false,png());
    }
    @Test void allHistoricalMigrationsValidate(){flyway.validate();assertEquals("51",flyway.info().current().getVersion().toString());}
    @Test void siblingSubmissionsRemainDistinctAndMergeCanBeUndone() throws Exception {
        var first=submit("First child","0771234567");var sibling=submit("Sibling","0771234567");var duplicate=submit("First child","0771234568");
        submissions.flush();
        var firstEntity=submissions.findByPublicId(first.id()).orElseThrow();
        var siblingEntity=submissions.findByPublicId(sibling.id()).orElseThrow();
        var duplicateEntity=submissions.findByPublicId(duplicate.id()).orElseThrow();
        UUID target=firstEntity.getGuestParticipant().getPublicId(),source=duplicateEntity.getGuestParticipant().getPublicId();
        assertNotEquals(target,siblingEntity.getGuestParticipant().getPublicId());
        var merge=admin.mergeGuests(actor.getPublicId(),target,source,"Verified duplicate",List.of("Manual review"));
        submissions.flush();assertEquals(target,duplicateEntity.getGuestParticipant().getPublicId());
        assertTrue(admin.participantMergeHistory().stream().anyMatch(m->m.id().equals(merge.id())));
        admin.undoParticipantMerge(actor.getPublicId(),merge.id(),"Correct mistaken merge");
        submissions.flush();assertEquals(source,duplicateEntity.getGuestParticipant().getPublicId());
        assertEquals(3,admin.participants().size());
    }
    @Test void anonymousRepeatDoesNotOverwriteClaimIdentity() throws Exception {
        submit("Child","0771234567");
        service.submit(null,null,"Sibling",LocalDate.now().minusYears(6),"Attacker","other@example.test","0771234567","LK","Western","Colombo","Drawing",null,null,true,false,png());
        participants.flush();
        assertTrue(participants.findAll().stream().allMatch(p->"owner@example.test".equals(p.getContact().getEmail())));
    }
    @Test void uploadPolicyAndInvalidImageAreEnforced() {
        assertTrue(service.uploadPolicy().maxFileSizeMb()>0);
        var invalid=new MockMultipartFile("photo","fake.png","image/png",new byte[]{1,2,3});
        assertEquals("PHOTO_INVALID",assertThrows(ApiException.class,()->service.submit(null,null,"Child",LocalDate.now().minusYears(8),"Parent",null,"0771234567","LK","Western","Colombo","Drawing",null,null,true,false,invalid)).getCode());
    }

    @Test void currentAdministratorStateControlsEveryRequest() throws Exception {
        String path="/api/v1/admin/kids-champ/participants";
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isUnauthorized());
        String normal=tokens.create(actor).value();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+normal)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        actor.replaceRoles(Set.of(roles.findByName("ROLE_ADMIN").orElseThrow()));users.flush();
        String token=tokens.create(actor).value();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+token)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        actor.setStatus(AccountStatus.SUSPENDED);users.flush();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+token)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        actor.setStatus(AccountStatus.ACTIVE);actor.replaceRoles(Set.of());users.flush();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+token)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
    }
    @Test void publicAndRecoveredRoutesResolve() throws Exception {
        for(String path:List.of("/api/v1/kids-champ/upload-policy","/api/v1/special-events","/api/v1/advertisements/slots/HOME_AFTER_HERO"))
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        actor.replaceRoles(Set.of(roles.findByName("ROLE_ADMIN").orElseThrow()));users.flush();String token=tokens.create(actor).value();
        for(String path:List.of("/api/v1/admin/kids-champ/participant-merges","/api/v1/admin/kids-champ/guests/duplicate-matches","/api/v1/admin/advertisements/history","/api/v1/admin/advertisements/analytics"))
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+token)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    }
    @Test void selectedPhotosSplitAndDownloadOnlyCompletesAfterTransfer() throws Exception {
        var a=submit("One","0771234567");var b=submit("Two","0771234567");var c=submit("Three","0771234567");submissions.flush();
        var config=settings.findById((short)1).orElseThrow();
        config.update("Drawing,Painting,Handcraft",10,"JPG, JPEG, PNG",0,17,5,java.time.LocalTime.NOON,2,14,3,3,false,50,"Test",actor);
        for(var value:submissions.findAll())value.review(ReviewStatus.APPROVED,null,actor);
        var split=admin.createSelectedBatches(actor.getPublicId(),List.of(a.id(),b.id(),c.id()),"Recover selected artwork");
        assertEquals(List.of(2,1),split.stream().map(KidsChampAdminService.BatchResponse::photoCount).toList());
        var download=admin.download(actor.getPublicId(),split.getFirst().id());
        try {
            assertNull(batches.findByPublicId(split.getFirst().id()).orElseThrow().getFirstDownloadedAt());
            try(var zip=new java.util.zip.ZipFile(download.path().toFile())){assertTrue(zip.size()>=2);}
            admin.completeDownload(download);
            assertNotNull(batches.findByPublicId(split.getFirst().id()).orElseThrow().getFirstDownloadedAt());
        } finally {admin.releaseDownload(download);}
        assertFalse(java.nio.file.Files.exists(download.path()));
    }
    @Test void verifiedClaimMovesOnlySelectedChild() throws Exception {
        var a=submit("One","0771234567");submit("Sibling","0771234567");submissions.flush();
        actor.setEmail("owner@example.test");actor.setEmailVerifiedAt(java.time.Instant.now());users.flush();
        var child=new lk.apluskids.platform.child.ChildProfileEntity();child.setUser(actor);child.setFullName("One");child.setDateOfBirth(LocalDate.now().minusYears(8));child.setGender(lk.apluskids.platform.child.Gender.BOY);child.setCountryCode("LK");child.setProvince("Western");child.setHometown("Colombo");children.saveAndFlush(child);
        UUID participant=submissions.findByPublicId(a.id()).orElseThrow().getGuestParticipant().getPublicId();
        assertEquals(1,service.claim(actor.getPublicId(),participant,child.getPublicId()).size());
        submissions.flush();assertEquals(1,service.claimable(actor.getPublicId()).size());assertEquals(1,service.profile(actor.getPublicId()).size());
    }
    @Test void advertisementHistoryAndMetricsAreAvailable(){
        var request=new lk.apluskids.platform.advertisement.AdvertisementService.AdvertisementRequest("Test ad","CARD","Promotion",null,null,null,"/market",true,"COVER","#FFFFFF",null,java.time.Instant.now().minusSeconds(60),java.time.Instant.now().plusSeconds(3600),5,1,List.of("HOME_AFTER_HERO"));
        var ad=advertisements.create(actor.getPublicId(),request);advertisements.status(actor.getPublicId(),ad.id(),"ACTIVE");advertisements.impression(ad.id());advertisements.click(ad.id());
        assertFalse(advertisements.history().isEmpty());var analytics=advertisements.analytics(ad.id(),7);
        assertEquals(7,analytics.days());assertEquals(1,analytics.series().getFirst().lifetimeImpressions());assertEquals(1,analytics.series().getFirst().lifetimeClicks());
    }

    @Test void superAdminOnlyEndpointsRetainTheirRestrictions() throws Exception {
        String path="/api/v1/admin/kids-champ/admin-history";
        actor.replaceRoles(Set.of(roles.findByName("ROLE_ADMIN").orElseThrow()));users.flush();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+tokens.create(actor).value())).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
        actor.replaceRoles(Set.of(roles.findByName("ROLE_SUPER_ADMIN").orElseThrow()));users.flush();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path).header("Authorization","Bearer "+tokens.create(actor).value())).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    }

    @Test void rootPublishedContentAndSpecialEventsStillWork() throws Exception {
        actor.replaceRoles(Set.of(roles.findByName("ROLE_ADMIN").orElseThrow()));users.flush();String token=tokens.create(actor).value();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1/admin/site-content/test-content").header("Authorization","Bearer "+token).contentType("application/json").content("{\"payload\":\"{\\\"headline\\\":\\\"test data\\\"}\"}")).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/site-content/test-content")).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.payload").value("{\"headline\":\"test data\"}"));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/admin/special-events").header("Authorization","Bearer "+token).contentType("application/json").content("{\"name\":\"Reconciliation event\",\"date\":\"2026-12-01\",\"place\":\"Colombo\",\"guests\":[],\"active\":true,\"displayOrder\":0}")).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/special-events")).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[0].name").value("Reconciliation event"));
    }
    @Test void changedCredentialsInvalidateExistingAdminToken() throws Exception {
        actor.replaceRoles(Set.of(roles.findByName("ROLE_ADMIN").orElseThrow()));users.flush();String token=tokens.create(actor).value();
        actor.setCredentialsChangedAt(java.time.Instant.now().plusSeconds(3));users.flush();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/admin/kids-champ/overview").header("Authorization","Bearer "+token)).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isForbidden());
    }
    @Test void configuredUploadSizeIsCheckedBeforeStorage(){
        var tooLarge=new MockMultipartFile("photo","large.png","image/png",new byte[]{1}){
            @Override public long getSize(){return (long)(service.uploadPolicy().maxFileSizeMb()+1)*1024*1024;}
        };
        assertEquals("PHOTO_TOO_LARGE",assertThrows(ApiException.class,()->service.submit(null,null,"Child",LocalDate.now().minusYears(8),"Parent",null,"0771234567","LK","Western","Colombo","Drawing",null,null,true,false,tooLarge)).getCode());
    }
    @Test void chainedMergesCannotDiscardEarlierUndoHistory() throws Exception {
        var a=submit("A","0771234567");var b=submit("B","0771234568");var c=submit("C","0771234569");submissions.flush();
        UUID ap=submissions.findByPublicId(a.id()).orElseThrow().getGuestParticipant().getPublicId();
        UUID bp=submissions.findByPublicId(b.id()).orElseThrow().getGuestParticipant().getPublicId();
        UUID cp=submissions.findByPublicId(c.id()).orElseThrow().getGuestParticipant().getPublicId();
        admin.mergeGuests(actor.getPublicId(),bp,ap,"Reviewed duplicate",List.of());
        assertEquals("MERGE_UNDO_DEPENDENCY",assertThrows(ApiException.class,()->admin.mergeGuests(actor.getPublicId(),cp,bp,"Another merge",List.of())).getCode());
    }
    @Test void softDeletedArtworkIsExcludedFromAutomaticQueue() throws Exception {
        var a=submit("Removed","0771234567");submissions.flush();var item=submissions.findByPublicId(a.id()).orElseThrow();item.review(ReviewStatus.APPROVED,null,actor);item.softDelete(actor);submissions.flush();
        assertEquals(0,admin.zipProgress().readyPhotos());
    }

    @Test void photoDeletionIsDeferredAndImmediatelyHidden() throws Exception {
        var result=submit("Pending deletion","0771234567");submissions.flush();
        var item=submissions.findByPublicId(result.id()).orElseThrow();String filename=item.getStoredFilename();
        admin.deletePhoto(actor.getPublicId(),result.id());
        assertTrue(storage.hasPhoto(filename),"Physical deletion must wait until transaction commit");
        assertFalse(service.track(item.getTrackingCode()).photoAvailable());
        assertEquals("PHOTO_DELETED",assertThrows(ApiException.class,()->admin.photo(result.id())).getCode());
    }
}
