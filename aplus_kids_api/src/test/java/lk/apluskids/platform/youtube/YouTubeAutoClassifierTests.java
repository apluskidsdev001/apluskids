package lk.apluskids.platform.youtube;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Map;
import org.junit.jupiter.api.Test;

class YouTubeAutoClassifierTests {

    @Test
    void classifiesShortsTrailersAndProgramsAccurately() {
        assertEquals("Trailer", YouTubeAutoClassifier.classifyType("A plus Trailers", "New show episode", "", "[]", 45));
        assertEquals("Trailer", YouTubeAutoClassifier.classifyType("", "Official Promo Teaser", "", "[]", 30));
        assertEquals("Short", YouTubeAutoClassifier.classifyType("shorts", "Fun clip", "", "[]", 95));
        assertEquals("Short", YouTubeAutoClassifier.classifyType("", "Cute moment #shorts", "", "[]", 75));
        assertEquals("Short", YouTubeAutoClassifier.classifyType("", "Quick Sinhala greeting", "", "[]", 49));
        assertEquals("Program", YouTubeAutoClassifier.classifyType("Kathandara Pencha", "කතාන්දර පැංචා", "", "[]", 920));
    }

    @Test
    void classifiesSinhalaAndEnglishPlaylistsIntoCanonicalWatchCategories() {
        Map<String, String> stories = YouTubeAutoClassifier.classifyCategories("Kathandara Pencha | කතාන්දර පැංචා", "Episode 1", "", "[]");
        assertTrue(stories.containsKey("stories"));

        Map<String, String> education = YouTubeAutoClassifier.classifyCategories("5 plus ශිෂ්‍යත්වය ලේසියි", "Lesson 4", "", "[]");
        assertTrue(education.containsKey("education"));

        Map<String, String> songs = YouTubeAutoClassifier.classifyCategories("JAM ROOM", "Kids music", "", "[]");
        assertTrue(songs.containsKey("songs"));

        Map<String, String> events = YouTubeAutoClassifier.classifyCategories("2026 Wesak", "Wesak lanterns", "", "[]");
        assertTrue(events.containsKey("events"));

        Map<String, String> fallback = YouTubeAutoClassifier.classifyCategories("Fun Factory", "Episode 12", "", "[]");
        assertTrue(fallback.containsKey("tv-programs"));
    }
}
