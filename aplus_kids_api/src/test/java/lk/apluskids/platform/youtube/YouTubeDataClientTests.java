package lk.apluskids.platform.youtube;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.net.http.*;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
class YouTubeDataClientTests {
    @Test @SuppressWarnings("unchecked") void sendsSecretInHeaderOnlyAndReadsUnicode()throws Exception{HttpClient http=mock(HttpClient.class);HttpResponse<String> response=mock(HttpResponse.class);when(response.statusCode()).thenReturn(200);when(response.body()).thenReturn("{\"items\":[{\"snippet\":{\"title\":\"අපේ කතාව\"}}]}");when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);var data=new YouTubeDataClient(http).get("videos",Map.of("part","snippet","id","test0000001"),"synthetic-key");assertEquals("අපේ කතාව",data.path("items").path(0).path("snippet").path("title").asText());ArgumentCaptor<HttpRequest> request=ArgumentCaptor.forClass(HttpRequest.class);verify(http).send(request.capture(),any(HttpResponse.BodyHandler.class));assertEquals("www.googleapis.com",request.getValue().uri().getHost());assertFalse(request.getValue().uri().toString().contains("synthetic-key"));assertEquals("synthetic-key",request.getValue().headers().firstValue("X-Goog-Api-Key").orElseThrow());}
    @Test @SuppressWarnings("unchecked") void quotaAndTransientFailuresAreSanitizedAndRetryable()throws Exception{for(int status:new int[]{403,429,500}){HttpClient http=mock(HttpClient.class);HttpResponse<String> response=mock(HttpResponse.class);when(response.statusCode()).thenReturn(status);when(response.body()).thenReturn("{\"error\":{\"message\":\"secret-must-not-leak\",\"errors\":[{\"reason\":\""+(status==403?"quotaExceeded":"backendError")+"\"}]}}");when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);var failure=assertThrows(YouTubeDataClient.Failure.class,()->new YouTubeDataClient(http).testKey("synthetic-key"));assertTrue(failure.retryable());assertEquals(status==403,failure.quota());assertFalse(failure.getMessage().contains("secret-must-not-leak"));}}
    @Test void rejectsUnsupportedResourcesBeforeNetwork(){HttpClient http=mock(HttpClient.class);assertThrows(IllegalArgumentException.class,()->new YouTubeDataClient(http).get("https://attacker.test",Map.of(),"synthetic-key"));verifyNoInteractions(http);}
    @Test @SuppressWarnings("unchecked") void empty200ResponseWithoutItemsSucceedsAnd404MapsToNotFound()throws Exception{
        HttpClient http=mock(HttpClient.class);
        HttpResponse<String> emptyOk=mock(HttpResponse.class);
        when(emptyOk.statusCode()).thenReturn(200);
        when(emptyOk.body()).thenReturn("{\"kind\":\"youtube#channelListResponse\",\"pageInfo\":{\"totalResults\":0}}");
        when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(emptyOk);
        var data=new YouTubeDataClient(http).get("channels",Map.of("part","id","forHandle","missing"),"synthetic-key");
        assertTrue(data.path("items").isMissingNode());

        HttpResponse<String> notFound=mock(HttpResponse.class);
        when(notFound.statusCode()).thenReturn(404);
        when(notFound.body()).thenReturn("{\"error\":{\"code\":404,\"errors\":[{\"reason\":\"playlistNotFound\"}]}}");
        when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(notFound);
        var failure=assertThrows(YouTubeDataClient.Failure.class,()->new YouTubeDataClient(http).get("playlistItems",Map.of("part","snippet","playlistId","UU_missing"),"synthetic-key"));
        assertEquals("YOUTUBE_RESOURCE_NOT_FOUND",failure.code());
        assertFalse(failure.retryable());
    }
}
