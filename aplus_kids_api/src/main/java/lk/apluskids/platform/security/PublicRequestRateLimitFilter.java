package lk.apluskids.platform.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Bounded per-instance rate limiting for public authentication, tracking, upload, redirect, media,
 * and credential-test endpoints. Evaluates decoded normalized request paths, honors forwarded
 * headers only from configured trusted proxies, aggregates IPv6 keys to /64, and uses LRU eviction
 * so IP rotation cannot trigger global fail-closed lockouts.
 */
public final class PublicRequestRateLimitFilter extends OncePerRequestFilter {
    private static final long WINDOW_NANOS = 60_000_000_000L;
    private static final int MAX_TRACKED_KEYS = 10_000;

    private final Map<String, Window> windows = new LinkedHashMap<>(1024, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Window> eldest) {
            return size() > MAX_TRACKED_KEYS;
        }
    };
    private final List<CidrMatcher> trustedProxies;
    private long requestCounter = 0;

    private record Window(long start, int count) {}
    public record Policy(String category, int limitPerMinute) {}

    public PublicRequestRateLimitFilter() {
        this("");
    }

    public PublicRequestRateLimitFilter(String trustedProxiesConfig) {
        this.trustedProxies = parseTrustedProxies(trustedProxiesConfig);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        Policy policy = resolvePolicy(request);
        if (policy == null) {
            chain.doFilter(request, response);
            return;
        }
        long now = System.nanoTime();
        String clientIp = bucketKeyForIp(resolveClientIp(request));
        String key = policy.category() + ":" + clientIp;
        boolean allowed;
        synchronized (windows) {
            if ((++requestCounter & 1023L) == 0L || windows.size() > (MAX_TRACKED_KEYS * 3) / 4) {
                windows.entrySet().removeIf(entry -> now - entry.getValue().start() > WINDOW_NANOS);
            }
            Window current = windows.get(key);
            if (current != null && now - current.start() > WINDOW_NANOS) {
                current = null;
            }
            int count = current == null ? 0 : current.count();
            allowed = count < policy.limitPerMinute();
            if (allowed) {
                windows.put(key, new Window(current == null ? now : current.start(), count + 1));
            }
        }
        if (!allowed) {
            response.setStatus(429);
            response.setHeader("Retry-After", "60");
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"REQUEST_LIMIT\",\"message\":\"Too many requests. Please wait and try again.\"}");
            return;
        }
        chain.doFilter(request, response);
    }

    public Policy resolvePolicy(HttpServletRequest request) {
        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) {
            return null;
        }
        String path = RequestPaths.normalized(request);
        if (path.isEmpty()) {
            return null;
        }
        if (path.equals("/api/v1/kids-champ/events")) {
            return new Policy("KIDS_CHAMP_EVENTS", 30);
        }
        if (path.startsWith("/api/v1/auth/") || path.startsWith("/api/v1/admin-invitations/")) {
            return new Policy("AUTH", 60);
        }
        if (path.equals("/api/v1/kids-champ/track") || path.startsWith("/api/v1/kids-champ/track/")) {
            return new Policy("TRACK", 60);
        }
        if ("POST".equalsIgnoreCase(method) && path.equals("/api/v1/kids-champ/submissions")) {
            return new Policy("KIDS_CHAMP_SUBMISSION", 30);
        }
        if ("POST".equalsIgnoreCase(method) && path.equals("/api/v1/birthday/requests")) {
            return new Policy("BIRTHDAY_REQUEST", 5);
        }
        if ("GET".equalsIgnoreCase(method) && path.startsWith("/api/v1/locations")) {
            return new Policy("LOCATION_CATALOGUE", 120);
        }
        if ("GET".equalsIgnoreCase(method) && path.equals("/api/v1/watch/views")) {
            return new Policy("WATCH_VIEW_TOTALS", 120);
        }
        if (path.startsWith("/api/v1/admin/youtube/configurations") && ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method))) {
            return new Policy("YOUTUBE_CREDENTIAL_TEST", 6);
        }
        if ("POST".equalsIgnoreCase(method) && ((path.startsWith("/api/v1/admin/youtube/channels/") && path.endsWith("/sync")) || (path.startsWith("/api/v1/admin/youtube/videos/") && path.endsWith("/refresh")))) {
            return new Policy("YOUTUBE_SYNC_TRIGGER", 20);
        }
        if (path.startsWith("/api/v1/admin/mail-settings") && ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method) || "DELETE".equalsIgnoreCase(method))) {
            return new Policy("MAIL_SETTINGS_ADMIN", 10);
        }
        if ("GET".equalsIgnoreCase(method) && path.startsWith("/api/v1/youtube/")) {
            return new Policy("YOUTUBE_CATALOGUE", 180);
        }
        if ("POST".equalsIgnoreCase(method) && path.startsWith("/api/v1/watch/views/")) {
            return new Policy("WATCH_VIEW_START", 120);
        }
        if (("POST".equalsIgnoreCase(method) || "PATCH".equalsIgnoreCase(method) || "DELETE".equalsIgnoreCase(method)) && (path.startsWith("/api/v1/watch/videos/") && path.endsWith("/comments") || path.startsWith("/api/v1/watch/comments/"))) {
            return new Policy("WATCH_COMMENT_WRITE", 20);
        }
        if ("POST".equalsIgnoreCase(method) && path.startsWith("/api/v1/watch/videos/") && (path.endsWith("/like") || path.endsWith("/save"))) {
            return new Policy("WATCH_ENGAGEMENT", 60);
        }
        if ("POST".equalsIgnoreCase(method) && path.startsWith("/api/v1/profile/email/")) {
            return new Policy("PROFILE_EMAIL_VERIFY", 10);
        }
        if ("POST".equalsIgnoreCase(method) && path.startsWith("/api/v1/advertisements/") && path.endsWith("/impression")) {
            return new Policy("AD_IMPRESSION", 180);
        }
        if ("GET".equalsIgnoreCase(method) && path.startsWith("/api/v1/advertisements/") && path.endsWith("/redirect")) {
            return new Policy("AD_REDIRECT", 120);
        }
        if ("GET".equalsIgnoreCase(method) && (path.startsWith("/api/v1/site-media/") || (path.startsWith("/api/v1/advertisements/") && path.contains("/assets/")) || (path.startsWith("/api/v1/special-events/") && path.endsWith("/cover")))) {
            return new Policy("PUBLIC_MEDIA", 180);
        }
        if ("GET".equalsIgnoreCase(method) && (path.startsWith("/api/v1/site-content/") || path.equals("/api/v1/header-navigation") || path.equals("/api/v1/special-events") || path.startsWith("/api/v1/advertisements/slots/"))) {
            return new Policy("PUBLIC_CONTENT", 240);
        }
        return null;
    }

    public String resolveClientIp(HttpServletRequest request) {
        String remoteAddr = normalizeIpLiteral(request.getRemoteAddr());
        if (remoteAddr.isEmpty()) {
            return "unknown";
        }
        if (!isTrustedProxy(remoteAddr)) {
            return remoteAddr;
        }
        List<String> forwardedChain = extractForwardedForChain(request);
        if (!forwardedChain.isEmpty()) {
            for (int i = forwardedChain.size() - 1; i >= 0; i--) {
                String candidate = normalizeIpLiteral(forwardedChain.get(i));
                if (!isValidIpLiteral(candidate)) {
                    return remoteAddr;
                }
                if (!isTrustedProxy(candidate)) {
                    return candidate;
                }
            }
        }
        String realIp = normalizeIpLiteral(request.getHeader("X-Real-IP"));
        if (isValidIpLiteral(realIp) && !isTrustedProxy(realIp)) {
            return realIp;
        }
        return remoteAddr;
    }

    private static String bucketKeyForIp(String ip) {
        if (ip == null || !ip.contains(":")) {
            return ip == null ? "unknown" : ip;
        }
        byte[] bytes = parseIpBytes(ip);
        if (bytes == null || bytes.length != 16) {
            return ip;
        }
        // Aggregate IPv6 addresses to /64 prefix to prevent trivial per-address rate-limit evasion
        StringBuilder sb = new StringBuilder(24);
        for (int i = 0; i < 8; i += 2) {
            if (i > 0) sb.append(':');
            sb.append(Integer.toHexString(((bytes[i] & 0xFF) << 8) | (bytes[i + 1] & 0xFF)));
        }
        return sb.append("::/64").toString();
    }

    boolean isTrustedProxy(String ip) {
        if (trustedProxies.isEmpty() || !isValidIpLiteral(ip)) {
            return false;
        }
        byte[] addressBytes = parseIpBytes(ip);
        if (addressBytes == null) {
            return false;
        }
        for (CidrMatcher matcher : trustedProxies) {
            if (matcher.matches(addressBytes)) {
                return true;
            }
        }
        return false;
    }

    private static List<String> extractForwardedForChain(HttpServletRequest request) {
        Enumeration<String> headers = request.getHeaders("X-Forwarded-For");
        if (headers == null || !headers.hasMoreElements()) {
            String single = request.getHeader("X-Forwarded-For");
            if (single == null || single.isBlank()) {
                return List.of();
            }
            headers = Collections.enumeration(List.of(single));
        }
        List<String> result = new ArrayList<>();
        while (headers.hasMoreElements()) {
            String header = headers.nextElement();
            if (header == null || header.isBlank()) {
                continue;
            }
            for (String token : header.split(",")) {
                String trimmed = token.trim();
                if (!trimmed.isEmpty()) {
                    result.add(trimmed);
                }
            }
        }
        return result;
    }

    private static String normalizeIpLiteral(String raw) {
        if (raw == null) {
            return "";
        }
        String value = raw.trim();
        if (value.startsWith("[") && value.endsWith("]") && value.length() > 2) {
            value = value.substring(1, value.length() - 1);
        }
        return value;
    }

    private static boolean isValidIpLiteral(String candidate) {
        if (candidate == null || candidate.isBlank()) {
            return false;
        }
        boolean looksIpv4 = candidate.matches("^(?:\\d{1,3}\\.){3}\\d{1,3}$");
        boolean looksIpv6 = candidate.contains(":");
        if (!looksIpv4 && !looksIpv6) {
            return false;
        }
        return parseIpBytes(candidate) != null;
    }

    private static byte[] parseIpBytes(String literal) {
        try {
            return InetAddress.getByName(literal).getAddress();
        } catch (UnknownHostException exception) {
            return null;
        }
    }

    private static List<CidrMatcher> parseTrustedProxies(String config) {
        if (config == null || config.isBlank()) {
            return List.of();
        }
        List<CidrMatcher> matchers = new ArrayList<>();
        for (String rawEntry : config.split(",")) {
            String entry = rawEntry.trim();
            if (entry.isEmpty()) {
                continue;
            }
            String ipPart = entry;
            int prefixBits = -1;
            int slash = entry.indexOf('/');
            if (slash > 0) {
                ipPart = entry.substring(0, slash).trim();
                try {
                    prefixBits = Integer.parseInt(entry.substring(slash + 1).trim());
                } catch (NumberFormatException ignored) {
                    continue;
                }
            }
            ipPart = normalizeIpLiteral(ipPart);
            if (!isValidIpLiteral(ipPart)) {
                continue;
            }
            byte[] networkBytes = parseIpBytes(ipPart);
            if (networkBytes == null) {
                continue;
            }
            int maxBits = networkBytes.length * 8;
            if (prefixBits < 0) {
                prefixBits = maxBits;
            }
            if (prefixBits < 0 || prefixBits > maxBits) {
                continue;
            }
            matchers.add(new CidrMatcher(networkBytes, prefixBits));
        }
        return List.copyOf(matchers);
    }

    private record CidrMatcher(byte[] network, int prefixBits) {
        boolean matches(byte[] address) {
            if (address.length != network.length) {
                return false;
            }
            int fullBytes = prefixBits / 8;
            int remainderBits = prefixBits % 8;
            for (int i = 0; i < fullBytes; i++) {
                if (address[i] != network[i]) {
                    return false;
                }
            }
            if (remainderBits > 0) {
                int mask = (0xFF << (8 - remainderBits)) & 0xFF;
                if ((address[fullBytes] & mask) != (network[fullBytes] & mask)) {
                    return false;
                }
            }
            return true;
        }
    }
}
