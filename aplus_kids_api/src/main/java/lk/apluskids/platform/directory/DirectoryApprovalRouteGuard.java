package lk.apluskids.platform.directory;

import jakarta.servlet.http.*;
import lk.apluskids.platform.security.RequestPaths;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.*;
import static lk.apluskids.platform.directory.DirectorySupport.*;

/** Protect older destructive and linked-profile mutation URLs as well as the new UI; direct requests cannot bypass review. */
@Configuration
public class DirectoryApprovalRouteGuard implements WebMvcConfigurer {
    @Override public void addInterceptors(InterceptorRegistry registry){registry.addInterceptor(interceptor()).addPathPatterns("/api/v1/admin/**");}
    HandlerInterceptor interceptor(){return new HandlerInterceptor(){
        @Override public boolean preHandle(HttpServletRequest request,HttpServletResponse response,Object handler){
            String path=RequestPaths.normalized(request),method=request.getMethod();
            boolean account=path.matches("/api/v1/admin/account-management/accounts/(guests/)?[^/]+(/restore)?")&&(method.equals("DELETE")||method.equals("POST"));
            boolean purge=path.startsWith("/api/v1/admin/account-management/permanent-deletion/");
            boolean merge=method.equals("POST")&&(path.matches("/api/v1/admin/kids-champ/guests/(merge|merge-registered|delete-registered-duplicate|delete-duplicate)")||path.matches("/api/v1/admin/kids-champ/participant-merges/[^/]+/undo"));
            boolean guest=method.equals("DELETE")&&path.matches("/api/v1/admin/kids-champ/guests/[^/]+");
            boolean participantEdit=method.equals("PATCH")&&path.matches("/api/v1/admin/kids-champ/participants/[^/]+");
            if(account||purge||merge||guest||participantEdit)throw conflict("This action requires a separate administrator's approval. Open Children & contacts → Approvals to submit or review it.");
            return true;
        }
    };}
}
