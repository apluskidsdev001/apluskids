package lk.apluskids.platform.directory;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import lk.apluskids.platform.common.error.ApiException;
import static org.junit.jupiter.api.Assertions.*;

class DirectoryApprovalRouteGuardTests {
    @Test void approvalPairIdsUseUnsignedUuidOrderMatchingPostgres() {
        UUID low = UUID.fromString("7fffffff-0000-4000-8000-000000000001");
        UUID high = UUID.fromString("80000000-0000-4000-8000-000000000001");
        // Java's signed UUID.compareTo puts 8000... before 7fff..., whereas PostgreSQL uuid < uuid is unsigned.
        assertTrue(high.compareTo(low) < 0);
        List<UUID> sorted = DirectoryApprovals.ids(List.of(high.toString(), low.toString()), 2);
        assertEquals(List.of(low, high), sorted);
    }

    @Test void legacyDestructiveEndpointsCannotBypassReview()throws Exception{
        var interceptor=new DirectoryApprovalRouteGuard().interceptor();String id="00000000-0000-4000-8000-000000000001";
        for(String path:List.of("/api/v1/admin/kids-champ/guests/merge","/api/v1/admin/kids-champ/guests/merge-registered","/api/v1/admin/kids-champ/guests/delete-registered-duplicate","/api/v1/admin/kids-champ/guests/delete-duplicate","/api/v1/admin/kids-champ/participant-merges/"+id+"/undo","/api/v1/admin/account-management/permanent-deletion/request","/api/v1/admin/account-management/permanent-deletion/confirm","/api/v1/admin/account-management/accounts/"+id+"/restore")){
            assertThrows(ApiException.class,()->interceptor.preHandle(new MockHttpServletRequest("POST",path),new MockHttpServletResponse(),new Object()),path);
        }
        for(String path:List.of("/api/v1/admin/account-management/accounts/"+id,"/%61pi/v1/admin/account-management/accounts/"+id,"/api/v1/admin/account-management/accounts/guests/"+id,"/api/v1/admin/kids-champ/guests/"+id))assertThrows(ApiException.class,()->interceptor.preHandle(new MockHttpServletRequest("DELETE",path),new MockHttpServletResponse(),new Object()),path);
        assertThrows(ApiException.class,()->interceptor.preHandle(new MockHttpServletRequest("PATCH","/api/v1/admin/kids-champ/participants/"+id),new MockHttpServletResponse(),new Object()));
        assertThrows(ApiException.class,()->interceptor.preHandle(new MockHttpServletRequest("PATCH","/%61pi/v1/admin/kids-champ/particip%61nts/"+id),new MockHttpServletResponse(),new Object()));
        assertTrue(interceptor.preHandle(new MockHttpServletRequest("GET","/api/v1/admin/account-management/accounts"),new MockHttpServletResponse(),new Object()));
        assertTrue(interceptor.preHandle(new MockHttpServletRequest("POST","/api/v1/admin/directory/approvals"),new MockHttpServletResponse(),new Object()));
    }
}
