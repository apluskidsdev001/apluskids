package lk.apluskids.platform.sitecontent;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.List;
import java.util.Map;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.youtube.YouTubeStore;
import org.junit.jupiter.api.Test;
class WatchVideoViewServiceTests {
    private static final String ID="5U8KT4cPSe8";
    private final PublishedSiteContentRepository published=mock(PublishedSiteContentRepository.class);
    private final WatchVideoViewRepository totals=mock(WatchVideoViewRepository.class);
    private final YouTubeStore catalogue=mock(YouTubeStore.class);
    private final WatchVideoViewService service=new WatchVideoViewService(published,totals,catalogue);
    @Test void countsEligibleStartsUsingAtomicCounter(){when(catalogue.trackable(ID)).thenReturn(true);when(totals.increment(ID)).thenReturn(42L);assertEquals(42L,service.recordStart(ID));verify(totals).increment(ID);verifyNoInteractions(published);}
    @Test void unknownKidsHiddenUnavailableAndUnpublishedVideosCannotBeCounted(){assertThrows(ApiException.class,()->service.recordStart(ID));assertThrows(ApiException.class,()->service.recordStart("bad"));verifyNoInteractions(totals);}
    @Test void batchesAreBoundedDeduplicatedAndPrivacyFiltered(){when(catalogue.trackableIds(List.of(ID))).thenReturn(List.of(ID));when(totals.totals(List.of(ID))).thenReturn(Map.of(ID,9L));assertEquals(Map.of(ID,9L),service.totals(ID+","+ID));assertThrows(ApiException.class,()->service.totals(ID+","));assertThrows(ApiException.class,()->service.totals((ID+",").repeat(101)));verify(totals,never()).increment(anyString());}
    @Test void acceptsOfficialLinksAndRejectsSpoofedHosts(){for(String url:List.of("https://youtu.be/"+ID,"https://www.youtube.com/watch?v="+ID,"https://youtube.com/shorts/"+ID,"https://www.youtube-nocookie.com/embed/"+ID))assertEquals(ID,WatchVideoViewService.youtubeId(url));for(String url:List.of("https://youtube.com.evil.test/watch?v="+ID,"https://user@youtube.com/watch?v="+ID,"javascript:alert(1)"))assertEquals("",WatchVideoViewService.youtubeId(url));}
}
