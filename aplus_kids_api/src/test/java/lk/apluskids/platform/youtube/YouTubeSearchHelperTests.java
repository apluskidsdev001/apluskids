package lk.apluskids.platform.youtube;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;

class YouTubeSearchHelperTests {

    @Test
    void normalizesMultilingualInputAndStripsZeroWidth() {
        assertEquals("කතන්දර ළමා", YouTubeSearchHelper.normalize("  කතන්දර\t  ළමා \n "));
        assertEquals("ක්ෂ", YouTubeSearchHelper.stripZeroWidth("ක්\u200Dෂ"));
        assertEquals("கதைகள்", YouTubeSearchHelper.normalize("கதைகள்"));
        assertEquals("アニメ", YouTubeSearchHelper.normalize("  アニメ "));
    }

    @Test
    void expandsCrossScriptSinglishSinhalaTamilAndEnglish() {
        List<String> fromSinglish = YouTubeSearchHelper.synonymsForToken("katha");
        assertTrue(fromSinglish.contains("කතා"));
        assertTrue(fromSinglish.contains("story"));

        List<String> fromSinhala = YouTubeSearchHelper.synonymsForToken("සිංදු");
        assertTrue(fromSinhala.contains("song"));
        assertTrue(fromSinhala.contains("sindu"));

        List<String> fromTamil = YouTubeSearchHelper.synonymsForToken("கதை");
        assertTrue(fromTamil.contains("story"));
        assertTrue(fromTamil.contains("කතා"));
    }

    @Test
    void generatesUnicodeSafeFuzzyStemsForTypoNames() {
        List<String> latinStems = YouTubeSearchHelper.buildFuzzyStems("ASAKK", List.of("ASAKK"));
        assertTrue(latinStems.contains("ASAK"));
        assertTrue(latinStems.contains("ASA"));
        assertTrue(latinStems.contains("SAKK"));
        assertTrue(latinStems.contains("AKK"));

        List<String> sinhalaStems = YouTubeSearchHelper.buildFuzzyStems("කතන්දරයා", List.of("කතන්දරයා"));
        assertFalse(sinhalaStems.isEmpty());
        assertTrue(sinhalaStems.stream().anyMatch(s -> s.startsWith("කතන්")));
    }

    @Test
    void escapesLikeWildcardsSafely() {
        assertEquals("%100\\%\\_test\\\\%", YouTubeSearchHelper.toContainsLike("100%_test\\"));
    }
}
