package lk.apluskids.platform.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.RequestPath;

/**
 * Resolves the percent-decoded, normalized application path using Spring Web's own PathContainer
 * segment decoding so security filters, rate limiters, and route guards cannot be bypassed via
 * percent-encoded ASCII characters (e.g. /%61pi/v1/...).
 */
public final class RequestPaths {
    private RequestPaths() {}

    public static String normalized(HttpServletRequest request) {
        if (request == null) {
            return "";
        }
        String uri = request.getRequestURI();
        if (uri == null || uri.isEmpty()) {
            return "";
        }
        try {
            PathContainer path = RequestPath.parse(uri, request.getContextPath()).pathWithinApplication();
            StringBuilder decoded = new StringBuilder(uri.length());
            for (PathContainer.Element element : path.elements()) {
                if (element instanceof PathContainer.PathSegment segment) {
                    decoded.append(segment.valueToMatch());
                } else {
                    decoded.append(element.value());
                }
            }
            return decoded.toString();
        } catch (IllegalArgumentException error) {
            return uri;
        }
    }
}
