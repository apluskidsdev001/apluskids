package lk.apluskids.platform.youtube;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Multilingual search normalization, cross-script Singlish/Sinhala/Tamil/English expansion,
 * and typo-tolerant stem generation for Watch video discovery.
 */
public final class YouTubeSearchHelper {
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");
    private static final Pattern TOKEN_SPLIT = Pattern.compile("[\\s,.;:|/\\\\()\\[\\]{}\"'?!~`+=*<>@#]+");
    private static final Pattern ZERO_WIDTH = Pattern.compile("[\\u200B\\u200C\\u200D\\uFEFF]");
    private static final Pattern CONTROL_CHARS = Pattern.compile("[\\p{Cntrl}]");

    // Bidirectional synonym groups linking Singlish, Sinhala Unicode, Tamil Unicode, and English terms.
    private static final List<List<String>> CROSS_SCRIPT_GROUPS = List.of(
        List.of("katha", "kathawa", "kathandara", "story", "stories", "jathaka", "jataka", "කතා", "කතාව", "කතන්දර", "ජාතක", "கதை", "kathai"),
        List.of("sindu", "sinduwa", "geetha", "geethaya", "gee", "kawi", "kavi", "song", "songs", "rhyme", "rhymes", "music", "සිංදු", "සින්දු", "ගීත", "කවි", "ළමා ගී", "பாடல்", "paadal"),
        List.of("akuru", "hodiya", "padama", "igena", "shishyathwa", "guru", "learn", "learning", "education", "lesson", "school", "alphabet", "dictation", "අකුරු", "හෝඩිය", "පාඩම", "ඉගෙන", "ශිෂ්‍යත්ව", "ගුරු", "கல்வி", "kalvi"),
        List.of("upandina", "upandinaya", "birthday", "birthdays", "subapathum", "උපන්දින", "සුබ පැතුම්", "பிறந்தநாள்"),
        List.of("avurudu", "awurudu", "aluth", "nakath", "new year", "අවුරුදු", "අලුත් අවුරුදු", "නැකැත්", "புத்தாண்டு"),
        List.of("wesak", "vesak", "poson", "poya", "වෙසක්", "පොසොන්", "පෝය"),
        List.of("christmas", "naththal", "natthal", "නත්තල්"),
        List.of("bana", "daham", "saddharma", "pirith", "බණ", "දහම්", "සද්ධර්ම", "පිරිත්"),
        List.of("lama", "podi", "punchi", "daru", "daruwo", "kids", "children", "child", "ළමා", "පොඩි", "පුංචි", "දරු", "குழந்தை", "kuzhandhai"),
        List.of("chithra", "chitra", "art", "craft", "drawing", "draw", "paint", "චිත්‍ර", "අත්කම්"),
        List.of("natuma", "natum", "dance", "dancing", "නැටුම්", "නටනවා"),
        List.of("tamil", "demala", "දෙමළ", "தமிழ்"),
        List.of("english", "ingrisi", "ඉංග්‍රීසි", "ஆங்கிலம்"),
        List.of("sinhala", "සිංහල", "சிங்களம்")
    );

    private static final Map<String, List<String>> LOOKUP = buildLookup();

    private YouTubeSearchHelper() {}

    private static Map<String, List<String>> buildLookup() {
        java.util.HashMap<String, List<String>> map = new java.util.HashMap<>();
        for (List<String> group : CROSS_SCRIPT_GROUPS) {
            for (String term : group) {
                map.put(stripZeroWidth(term.toLowerCase(Locale.ROOT)), group);
            }
        }
        return Map.copyOf(map);
    }

    public static String normalize(String raw) {
        if (raw == null) return "";
        String nfc = Normalizer.normalize(raw, Normalizer.Form.NFC);
        String cleaned = CONTROL_CHARS.matcher(nfc).replaceAll(" ");
        cleaned = WHITESPACE.matcher(cleaned.strip()).replaceAll(" ");
        if (cleaned.length() > 200) {
            cleaned = cleaned.substring(0, 200).strip();
        }
        return cleaned;
    }

    public static String stripZeroWidth(String value) {
        if (value == null || value.isEmpty()) return "";
        return ZERO_WIDTH.matcher(value).replaceAll("");
    }

    public static String escapeLike(String value) {
        return value
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_");
    }

    public static String toContainsLike(String value) {
        return "%" + escapeLike(value) + "%";
    }

    public static List<String> extractTokens(String normalized) {
        if (normalized == null || normalized.isBlank()) return List.of();
        String[] parts = TOKEN_SPLIT.split(normalized);
        Set<String> tokens = new LinkedHashSet<>();
        for (String part : parts) {
            String trimmed = part.strip();
            if (!trimmed.isEmpty()) {
                tokens.add(trimmed);
                if (tokens.size() >= 6) break;
            }
        }
        return List.copyOf(tokens);
    }

    /**
     * Returns alternative search terms in other scripts/languages (e.g., Singlish -> Sinhala/Tamil/English)
     * for a single token. Never includes duplicate entries and bounds expansion size safely.
     */
    public static List<String> synonymsForToken(String token) {
        if (token == null || token.isBlank()) return List.of();
        String key = stripZeroWidth(token.toLowerCase(Locale.ROOT));
        List<String> direct = LOOKUP.get(key);
        if (direct != null) {
            return direct.stream().filter(t -> !stripZeroWidth(t.toLowerCase(Locale.ROOT)).equals(key)).limit(8).toList();
        }
        // Prefix match for longer Singlish/Sinhala inflected words (e.g., "kathandara", "sinduwak")
        if (key.length() >= 4) {
            for (Map.Entry<String, List<String>> entry : LOOKUP.entrySet()) {
                String known = entry.getKey();
                if (known.length() >= 4 && (key.startsWith(known) || known.startsWith(key))) {
                    return entry.getValue().stream()
                        .filter(t -> !stripZeroWidth(t.toLowerCase(Locale.ROOT)).equals(key))
                        .limit(8)
                        .toList();
                }
            }
        }
        return List.of();
    }

    /**
     * Generates bounded Unicode-safe substring stems (prefixes and suffixes) to find related
     * videos by name when no exact match exists (e.g. "ASAKK" -> "asak", "asa", "sakk", "akk";
     * Sinhala "කතන්දරයා" -> "කතන්දර", "කතන්ද", "කත").
     */
    public static List<String> buildFuzzyStems(String normalized, List<String> tokens) {
        Set<String> stems = new LinkedHashSet<>();
        List<String> sources = tokens.isEmpty() ? List.of(normalized) : tokens;
        for (String src : sources) {
            String clean = stripZeroWidth(src).strip();
            int cpLen = clean.codePointCount(0, clean.length());
            if (cpLen < 2) continue;

            // Progressively shorter prefixes (handles trailing typos/suffixes in any script)
            if (cpLen >= 4) {
                stems.add(sliceCodePoints(clean, 0, cpLen - 1));
            }
            if (cpLen >= 5) {
                stems.add(sliceCodePoints(clean, 0, cpLen - 2));
            }
            if (cpLen >= 4) {
                stems.add(sliceCodePoints(clean, 0, 3));
            }
            // Trailing suffix (handles leading typos like "ASAKK" -> "sakk", "akk")
            if (cpLen >= 5) {
                stems.add(sliceCodePoints(clean, 1, cpLen));
                stems.add(sliceCodePoints(clean, cpLen - 3, cpLen));
            } else if (cpLen == 4) {
                stems.add(sliceCodePoints(clean, 1, 4));
            }
            if (cpLen == 3) {
                stems.add(sliceCodePoints(clean, 0, 2));
            }
            // Add cross-script synonyms as high-signal related stems
            for (String syn : synonymsForToken(clean)) {
                stems.add(syn);
                if (stems.size() >= 10) break;
            }
            if (stems.size() >= 10) break;
        }
        stems.remove(stripZeroWidth(normalized));
        List<String> bounded = new ArrayList<>();
        for (String s : stems) {
            if (!s.isBlank() && s.codePointCount(0, s.length()) >= 2) {
                bounded.add(s);
                if (bounded.size() >= 8) break;
            }
        }
        return bounded;
    }

    private static String sliceCodePoints(String text, int startCp, int endCp) {
        int start = text.offsetByCodePoints(0, Math.max(0, startCp));
        int end = text.offsetByCodePoints(0, Math.min(text.codePointCount(0, text.length()), endCp));
        return text.substring(start, end);
    }
}
