package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class YouTubeStore {
    static final ObjectMapper JSON = new ObjectMapper();
    static final String PUBLIC = "c.enabled AND c.public_visible AND o.published AND NOT o.hidden AND v.availability='PUBLIC' AND NOT v.metadata_purged AND v.metadata_checked_at > now()-interval '29 days'";
    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;
    public YouTubeStore(JdbcTemplate jdbc) { this.jdbc = jdbc; this.named = new NamedParameterJdbcTemplate(jdbc); }

    public List<Configuration> configurations() {
        return jdbc.query("SELECT id,label,key_suffix,enabled,daily_quota_limit,connection_status,tested_at FROM youtube_api_configurations ORDER BY created_at",
            (r,n) -> new Configuration(r.getObject("id",UUID.class),r.getString("label"),"********"+r.getString("key_suffix"),r.getBoolean("enabled"),r.getInt("daily_quota_limit"),r.getString("connection_status"),instant(r,"tested_at")));
    }
    SavedKey key(UUID id) {
        return jdbc.query("SELECT id,encrypted_key,enabled,daily_quota_limit FROM youtube_api_configurations WHERE id=?", (r,n) -> new SavedKey(r.getObject(1,UUID.class),r.getString(2),r.getBoolean(3),r.getInt(4)),id).stream().findFirst().orElseThrow(() -> bad("YOUTUBE_CONFIG_NOT_FOUND","API configuration was not found."));
    }
    public void saveKey(UUID id,String label,String encrypted,String suffix,boolean enabled,int quota) {
        jdbc.update("INSERT INTO youtube_api_configurations(id,label,encrypted_key,key_suffix,enabled,daily_quota_limit,tested_at) VALUES (?,?,?,?,?,?,now()) ON CONFLICT(id) DO UPDATE SET label=EXCLUDED.label,encrypted_key=EXCLUDED.encrypted_key,key_suffix=EXCLUDED.key_suffix,enabled=EXCLUDED.enabled,daily_quota_limit=EXCLUDED.daily_quota_limit,connection_status='VALID',tested_at=now(),updated_at=now()",id,label,encrypted,suffix,enabled,quota);
    }
    public void updateConfiguration(UUID id,boolean enabled,int quota) { key(id); jdbc.update("UPDATE youtube_api_configurations SET enabled=?,daily_quota_limit=?,updated_at=now() WHERE id=?",enabled,quota,id); }
    public void deleteConfiguration(UUID id) {
        key(id);
        if (jdbc.queryForObject("SELECT count(*) FROM youtube_channels WHERE api_configuration_id=?",Long.class,id)>0) throw bad("YOUTUBE_CONFIG_IN_USE","Reassign connected channels before deleting this API configuration.");
        jdbc.update("DELETE FROM youtube_api_configurations WHERE id=?",id);
    }
    public boolean reserveQuota(UUID id) {
        LocalDate day=LocalDate.now(ZoneId.of("America/Los_Angeles"));
        jdbc.update("INSERT INTO youtube_quota_usage(api_configuration_id,quota_day,units) VALUES (?,?,0) ON CONFLICT DO NOTHING",id,day);
        return jdbc.update("UPDATE youtube_quota_usage q SET units=units+1 FROM youtube_api_configurations c WHERE q.api_configuration_id=c.id AND c.id=? AND q.quota_day=? AND q.units<c.daily_quota_limit",id,day)==1;
    }
    public List<Channel> channels() { return jdbc.query("SELECT * FROM youtube_channels ORDER BY created_at",(r,n)->channel(r)); }
    public List<Channel> publicChannels() { return jdbc.query("SELECT * FROM youtube_channels WHERE enabled AND public_visible AND name <> '' AND metadata_checked_at > now() - interval '29 days' ORDER BY created_at",(r,n)->channel(r)); }
    public Channel channel(String id) { return jdbc.query("SELECT * FROM youtube_channels WHERE id=?",(r,n)->channel(r),id).stream().findFirst().orElseThrow(()->bad("YOUTUBE_CHANNEL_NOT_FOUND","Channel was not found.")); }
    public boolean configured() { return jdbc.queryForObject("SELECT count(*) FROM youtube_channels",Long.class)>0; }
    public void connectionStatus(UUID id,String status,String expectedCiphertext){jdbc.update("UPDATE youtube_api_configurations SET connection_status=?,updated_at=now() WHERE id=? AND encrypted_key=?",status,id,expectedCiphertext);}
    public void connect(Channel channel) {
        jdbc.update("INSERT INTO youtube_channels(id,name,handle,thumbnail_url,uploads_playlist_id,api_configuration_id,enabled,public_visible,auto_publish,default_category_id,default_category_name) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,handle=EXCLUDED.handle,thumbnail_url=EXCLUDED.thumbnail_url,uploads_playlist_id=EXCLUDED.uploads_playlist_id,api_configuration_id=EXCLUDED.api_configuration_id,enabled=EXCLUDED.enabled,public_visible=EXCLUDED.public_visible,auto_publish=EXCLUDED.auto_publish,default_category_id=EXCLUDED.default_category_id,default_category_name=EXCLUDED.default_category_name,updated_at=now()",
            channel.id(),channel.name(),channel.handle(),channel.thumbnailUrl(),channel.uploadsPlaylistId(),channel.apiConfigurationId(),channel.enabled(),channel.publicVisible(),channel.autoPublish(),channel.defaultCategoryId(),channel.defaultCategoryName());
    }
    public void updateChannel(String id,ChannelUpdate next,String categoryName) {
        channel(id);key(next.apiConfigurationId());
        jdbc.update("UPDATE youtube_channels SET api_configuration_id=?,enabled=?,public_visible=?,auto_publish=?,default_category_id=?,default_category_name=?,updated_at=now() WHERE id=?",next.apiConfigurationId(),next.enabled(),next.publicVisible(),next.autoPublish(),empty(next.defaultCategoryId()),categoryName,id);
    }
    public Settings settings() { return jdbc.queryForObject("SELECT * FROM youtube_sync_settings WHERE id=1",(r,n)->new Settings(r.getBoolean("enabled"),r.getInt("new_video_interval_minutes"),r.getInt("metadata_interval_hours"),r.getInt("availability_interval_hours"))); }
    public void settings(Settings next) { jdbc.update("UPDATE youtube_sync_settings SET enabled=?,new_video_interval_minutes=?,metadata_interval_hours=?,availability_interval_hours=?,updated_at=now() WHERE id=1",next.enabled(),next.newVideoIntervalMinutes(),next.metadataIntervalHours(),next.availabilityIntervalHours()); }

    @Transactional
    public void override(String id,OverrideRequest next) {
        override(id,next,categoryOptions(),programmeOptions());
    }

    private void override(String id,OverrideRequest next,List<Category> categories,List<Category> programmes) {
        if(!Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM youtube_videos WHERE id=?)",Boolean.class,id)))throw bad("YOUTUBE_VIDEO_NOT_FOUND","Video was not found.");
        String programmeName=null;
        if(next.programmeId()!=null)programmeName=next.programmeId().isBlank()?"":programmes.stream().filter(p->p.id().equals(next.programmeId())).findFirst().orElseThrow(()->bad("YOUTUBE_PROGRAMME_INVALID","Choose an existing programme.")).name();
        if(next.categoryIds()!=null && (next.categoryIds().size()>20 || !categories.stream().map(Category::id).toList().containsAll(next.categoryIds())))throw bad("YOUTUBE_CATEGORY_INVALID","Choose existing Watch categories.");
        if(next.featuredOrder()!=null && (next.featuredOrder()<0 || next.featuredOrder()>100000))throw bad("YOUTUBE_ORDER_INVALID","Featured order must be between 0 and 100000.");
        if(next.type()!=null && !List.of("Program","Trailer","Short").contains(next.type()))throw bad("YOUTUBE_TYPE_INVALID","Choose Program, Trailer or Short. Shorts must be classified explicitly.");
        if(next.customTitle()!=null && next.customTitle().length()>500 || next.customDescription()!=null && next.customDescription().length()>20000)throw bad("YOUTUBE_OVERRIDE_INVALID","Title or description is too long.");
        jdbc.update("UPDATE youtube_video_overrides SET published=COALESCE(?,published),hidden=COALESCE(?,hidden),featured=COALESCE(?,featured),featured_order=COALESCE(?,featured_order),programme_id=COALESCE(?,programme_id),programme_name=COALESCE(?,programme_name),custom_title=CASE WHEN ? THEN NULLIF(?,'') ELSE custom_title END,custom_description=CASE WHEN ? THEN NULLIF(?,'') ELSE custom_description END,video_type=COALESCE(?,video_type),manual_type_override=CASE WHEN ? THEN TRUE ELSE manual_type_override END,manual_category_override=CASE WHEN ? THEN TRUE ELSE manual_category_override END,updated_at=now() WHERE video_id=?",next.published(),next.hidden(),next.featured(),next.featuredOrder(),next.programmeId(),programmeName,next.customTitle()!=null,next.customTitle(),next.customDescription()!=null,next.customDescription(),next.type(),next.type()!=null,next.categoryIds()!=null,id);
        if(next.categoryIds()!=null){jdbc.update("DELETE FROM youtube_video_categories WHERE video_id=?",id);for(Category category:categories)if(next.categoryIds().contains(category.id()))jdbc.update("INSERT INTO youtube_video_categories(video_id,category_id,category_name) VALUES (?,?,?)",id,category.id(),category.name());}
    }

    @Transactional
    public void bulkOverride(BulkOverride request) {
        if(request.videoIds()==null || request.videoIds().isEmpty() || request.videoIds().size()>100 || request.changes()==null)throw bad("YOUTUBE_BULK_INVALID","Select between 1 and 100 videos and a change.");
        List<Category> categories=categoryOptions();
        List<Category> programmes=programmeOptions();
        for(String id:request.videoIds())override(id,request.changes(),categories,programmes);
    }

    public List<Category> categoryOptions() {
        JsonNode content=cms("aplus-published-watch-categories");List<Category> result=new ArrayList<>();
        if(content.isArray()) for(JsonNode item:content) if(item.path("active").asBoolean()) result.add(new Category(item.path("id").asText(),item.path("name").asText()));
        return result;
    }
    public List<Category> programmeOptions() {
        JsonNode programmes=cms("aplus-published-info-content").path("programmes");Map<String,Category> result=new LinkedHashMap<>();
        for(String list:List.of("featured","overview")) for(JsonNode item:programmes.path(list)) {String id=item.path("id").asText();if(!id.isBlank())result.put(id,new Category(id,item.path("name").asText()));}
        return List.copyOf(result.values());
    }
    JsonNode cms(String key) { return jdbc.query("SELECT payload FROM published_site_content WHERE content_key=?",(r,n)->parse(r.getString(1)),key).stream().findFirst().orElse(JSON.createObjectNode()); }

    public Page<Video> videos(Query query,boolean admin) {
        int page=Math.max(0,Math.min(100000,query.page())),size=Math.max(1,Math.min(48,query.size()));
        Map<String,Object> p=new LinkedHashMap<>();StringBuilder where=new StringBuilder(admin?"TRUE":PUBLIC);
        String search = YouTubeSearchHelper.normalize(query.search());
        boolean hasSearch = !search.isBlank();
        List<String> tokens = List.of();
        if(hasSearch) {
            String noZwj = YouTubeSearchHelper.stripZeroWidth(search);
            p.put("q", search);
            p.put("like", YouTubeSearchHelper.toContainsLike(search));
            p.put("likeNoZwj", YouTubeSearchHelper.toContainsLike(noZwj));
            tokens = YouTubeSearchHelper.extractTokens(search);
            StringBuilder searchClause = new StringBuilder();
            // 1. Full-text search + exact/substring match across title, description, tags, channel, programme, categories, playlists (Unicode + ZWJ-safe)
            searchClause.append("(v.search_document @@ websearch_to_tsquery('simple',:q) ")
                .append("OR v.id ILIKE :like ESCAPE '\\' ")
                .append("OR v.title ILIKE :like ESCAPE '\\' ")
                .append("OR replace(v.title, chr(8205), '') ILIKE :likeNoZwj ESCAPE '\\' ")
                .append("OR v.description ILIKE :like ESCAPE '\\' ")
                .append("OR v.channel_title ILIKE :like ESCAPE '\\' ")
                .append("OR v.tags::text ILIKE :like ESCAPE '\\' ")
                .append("OR o.programme_name ILIKE :like ESCAPE '\\' ")
                .append("OR COALESCE(o.custom_title,'') ILIKE :like ESCAPE '\\' ")
                .append("OR COALESCE(o.custom_description,'') ILIKE :like ESCAPE '\\' ")
                .append("OR EXISTS (SELECT 1 FROM youtube_video_categories sc WHERE sc.video_id=v.id AND sc.category_name ILIKE :like ESCAPE '\\') ")
                .append("OR EXISTS (SELECT 1 FROM youtube_playlist_videos spv JOIN youtube_playlists sp ON sp.id=spv.playlist_id WHERE spv.video_id=v.id AND sp.title ILIKE :like ESCAPE '\\')");
            // 2. Multi-word & cross-script (Singlish <-> Sinhala <-> Tamil <-> English) token matching
            if (!tokens.isEmpty()) {
                searchClause.append(" OR (");
                for (int i = 0; i < tokens.size(); i++) {
                    if (i > 0) searchClause.append(" AND ");
                    String tok = tokens.get(i);
                    List<String> variants = new ArrayList<>();
                    variants.add(tok);
                    variants.addAll(YouTubeSearchHelper.synonymsForToken(tok));
                    searchClause.append("(");
                    for (int j = 0; j < variants.size(); j++) {
                        if (j > 0) searchClause.append(" OR ");
                        String key = "st_" + i + "_" + j;
                        p.put(key, YouTubeSearchHelper.toContainsLike(YouTubeSearchHelper.stripZeroWidth(variants.get(j))));
                        searchClause.append("replace(COALESCE(NULLIF(o.custom_title,''), v.title), chr(8205), '') ILIKE :").append(key).append(" ESCAPE '\\' ")
                            .append("OR replace(v.description, chr(8205), '') ILIKE :").append(key).append(" ESCAPE '\\' ")
                            .append("OR replace(o.programme_name, chr(8205), '') ILIKE :").append(key).append(" ESCAPE '\\' ")
                            .append("OR replace(v.tags::text, chr(8205), '') ILIKE :").append(key).append(" ESCAPE '\\' ")
                            .append("OR EXISTS (SELECT 1 FROM youtube_video_categories sc2 WHERE sc2.video_id=v.id AND sc2.category_name ILIKE :").append(key).append(" ESCAPE '\\') ")
                            .append("OR EXISTS (SELECT 1 FROM youtube_playlist_videos spv2 JOIN youtube_playlists sp2 ON sp2.id=spv2.playlist_id WHERE spv2.video_id=v.id AND replace(sp2.title, chr(8205), '') ILIKE :").append(key).append(" ESCAPE '\\')");
                    }
                    searchClause.append(")");
                }
                searchClause.append(")");
            }
            searchClause.append(")");
            where.append(" AND ").append(searchClause);
        }
        if(!empty(query.channel()).isBlank()){where.append(" AND v.channel_id=:channel");p.put("channel",query.channel());}
        if(!empty(query.category()).isBlank()){List<String> ids=List.of(query.category().split(",",-1));if(ids.size()>20)throw bad("YOUTUBE_CATEGORY_INVALID","Choose at most 20 categories.");where.append(" AND EXISTS(SELECT 1 FROM youtube_video_categories fc WHERE fc.video_id=v.id AND fc.category_id IN (:categories))");p.put("categories",ids);}
        boolean hasPlaylist = !empty(query.playlist()).isBlank();
        if(hasPlaylist){where.append(" AND EXISTS(SELECT 1 FROM youtube_playlist_videos fp WHERE fp.video_id=v.id AND fp.playlist_id=:playlist)");p.put("playlist",query.playlist());}
        if(!empty(query.type()).isBlank()){
            if("Regular".equalsIgnoreCase(query.type()) || "!Short".equalsIgnoreCase(query.type())){
                where.append(" AND o.video_type<>'Short'");
            } else {
                where.append(" AND o.video_type=:type");p.put("type",query.type());
            }
        }
        if(admin) switch(empty(query.status())) {case "published"->where.append(" AND o.published AND NOT o.hidden");case "hidden"->where.append(" AND o.hidden");case "draft"->where.append(" AND NOT o.published AND NOT o.hidden");case "unavailable"->where.append(" AND v.availability<>'PUBLIC'");default->{} }
        if("featured".equals(query.status()))where.append(" AND o.featured");
        if(!empty(query.from()).isBlank()){p.put("from",date(query.from()));where.append(" AND v.published_at>=CAST(:from AS date)");}
        if(!empty(query.to()).isBlank()){p.put("to",date(query.to()));where.append(" AND v.published_at<(CAST(:to AS date)+interval '1 day')");}
        StringBuilder titleSynonymRank = new StringBuilder();
        if (hasSearch && !tokens.isEmpty()) {
            List<String> titleSyns = new ArrayList<>();
            for (int i = 0; i < tokens.size(); i++) {
                List<String> syns = YouTubeSearchHelper.synonymsForToken(tokens.get(i));
                for (int j = 0; j < syns.size(); j++) {
                    titleSyns.add("st_" + i + "_" + (j + 1));
                }
            }
            if (!titleSyns.isEmpty()) {
                titleSynonymRank.append(" WHEN ");
                for (int k = 0; k < titleSyns.size(); k++) {
                    if (k > 0) titleSynonymRank.append(" OR ");
                    titleSynonymRank.append("replace(COALESCE(NULLIF(o.custom_title,''),v.title), chr(8205), '') ILIKE :").append(titleSyns.get(k)).append(" ESCAPE '\\'");
                }
                titleSynonymRank.append(" THEN 1");
            }
        }
        String sort=switch(empty(query.sort())) {
            case "title"->"COALESCE(NULLIF(o.custom_title,''),v.title),v.id";
            case "oldest"->"v.published_at ASC NULLS LAST,v.id";
            case "views"->"v.youtube_view_count DESC NULLS LAST,v.id";
            case "siteViews"->"COALESCE(w.view_count,0) DESC,v.id";
            case "featured"->"o.featured DESC,o.featured_order,v.published_at DESC NULLS LAST,v.id";
            case "playlist"->hasPlaylist ? "(SELECT MIN(pv2.position) FROM youtube_playlist_videos pv2 WHERE pv2.playlist_id=:playlist AND pv2.video_id=v.id) ASC NULLS LAST,v.published_at DESC NULLS LAST,v.id" : "v.published_at DESC NULLS LAST,v.id";
            default->hasSearch
                ? "CASE WHEN replace(COALESCE(NULLIF(o.custom_title,''),v.title), chr(8205), '') ILIKE :likeNoZwj ESCAPE '\\' THEN 0" + titleSynonymRank + " ELSE 2 END, v.published_at DESC NULLS LAST, v.id"
                : "v.published_at DESC NULLS LAST,v.id";
        };
        String joins=" FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id LEFT JOIN watch_video_view_totals w ON w.youtube_video_id=v.id ";
        long total=named.queryForObject("SELECT count(*)"+joins+" WHERE "+where,p,Long.class);
        p.put("limit",size);p.put("offset",(long)page*size);
        String fields="v.*,c.thumbnail_url AS channel_thumbnail_url,COALESCE(NULLIF(o.custom_title,''),v.title) AS display_title,COALESCE(o.custom_description,v.description) AS display_description,o.published,o.hidden,o.featured,o.featured_order,o.programme_id,o.programme_name,o.video_type,CASE WHEN v.made_for_kids=false THEN w.view_count ELSE NULL END AS site_views"+categoryField();
        List<Video> items=named.query("SELECT "+fields+joins+" WHERE "+where+" ORDER BY "+sort+" LIMIT :limit OFFSET :offset",p,(r,n)->video(r));
        if (!admin && hasSearch && total == 0 && page == 0) {
            SuggestionResult suggested = findRelatedSuggestions(query, search, tokens, Math.min(12, Math.max(8, size)));
            return new Page<>(items, total, page, size, 0, configured(), suggested.items(), suggested.reason());
        }
        return new Page<>(items,total,page,size,(total+size-1)/size,configured());
    }

    private record SuggestionResult(List<Video> items, String reason) {}

    private SuggestionResult findRelatedSuggestions(Query query, String normalizedSearch, List<String> tokens, int limit) {
        String fields = "v.*,c.thumbnail_url AS channel_thumbnail_url,COALESCE(NULLIF(o.custom_title,''),v.title) AS display_title,COALESCE(o.custom_description,v.description) AS display_description,o.published,o.hidden,o.featured,o.featured_order,o.programme_id,o.programme_name,o.video_type,CASE WHEN v.made_for_kids=false THEN w.view_count ELSE NULL END AS site_views" + categoryField();
        String joins = " FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id LEFT JOIN watch_video_view_totals w ON w.youtube_video_id=v.id ";

        // Tier 1 & 2: Fuzzy trigram name similarity + partial tokens + prefix/suffix stems + cross-script synonyms
        List<String> stems = YouTubeSearchHelper.buildFuzzyStems(normalizedSearch, tokens);
        List<String> fuzzyTokens = new ArrayList<>();
        if (tokens.size() > 1) fuzzyTokens.addAll(tokens);
        fuzzyTokens.addAll(stems);

        List<Video> fuzzy = queryFuzzyRelated(fields, joins, normalizedSearch, fuzzyTokens, query.channel(), query.category(), limit);
        if (fuzzy.isEmpty() && (!empty(query.channel()).isBlank() || !empty(query.category()).isBlank())) {
            // Relax category/channel restriction so related videos across the entire library are suggested
            fuzzy = queryFuzzyRelated(fields, joins, normalizedSearch, fuzzyTokens, "", "", limit);
        }
        if (!fuzzy.isEmpty()) {
            return new SuggestionResult(fuzzy, "fuzzy");
        }

        // Tier 3: Guaranteed popular fallback so the visitor always gets helpful suggestions
        Map<String, Object> fallbackParams = new LinkedHashMap<>();
        StringBuilder fallbackWhere = new StringBuilder(PUBLIC);
        if (!empty(query.channel()).isBlank()) {
            fallbackWhere.append(" AND v.channel_id=:channel");
            fallbackParams.put("channel", query.channel());
        }
        if (!empty(query.category()).isBlank()) {
            List<String> ids = List.of(query.category().split(",", -1));
            if (ids.size() <= 20) {
                fallbackWhere.append(" AND EXISTS(SELECT 1 FROM youtube_video_categories fc WHERE fc.video_id=v.id AND fc.category_id IN (:categories))");
                fallbackParams.put("categories", ids);
            }
        }
        fallbackParams.put("limit", Math.min(8, limit));
        List<Video> popular = named.query(
            "SELECT " + fields + joins + " WHERE " + fallbackWhere + " ORDER BY v.youtube_view_count DESC NULLS LAST, v.published_at DESC NULLS LAST, v.id LIMIT :limit",
            fallbackParams,
            (r, n) -> video(r)
        );
        if (popular.isEmpty() && (!empty(query.channel()).isBlank() || !empty(query.category()).isBlank())) {
            popular = named.query(
                "SELECT " + fields + joins + " WHERE " + PUBLIC + " ORDER BY v.youtube_view_count DESC NULLS LAST, v.published_at DESC NULLS LAST, v.id LIMIT :limit",
                Map.of("limit", Math.min(8, limit)),
                (r, n) -> video(r)
            );
        }
        return new SuggestionResult(popular, popular.isEmpty() ? "" : "popular");
    }

    private List<Video> queryFuzzyRelated(String fields, String joins, String normalizedSearch, List<String> fuzzyTokens, String channel, String category, int limit) {
        Map<String, Object> p = new LinkedHashMap<>();
        String qLower = YouTubeSearchHelper.stripZeroWidth(normalizedSearch).toLowerCase(java.util.Locale.ROOT);
        p.put("qLower", qLower);
        p.put("limit", limit);

        StringBuilder where = new StringBuilder(PUBLIC);
        if (!empty(channel).isBlank()) {
            where.append(" AND v.channel_id=:channel");
            p.put("channel", channel);
        }
        if (!empty(category).isBlank()) {
            List<String> ids = List.of(category.split(",", -1));
            if (ids.size() <= 20) {
                where.append(" AND EXISTS(SELECT 1 FROM youtube_video_categories fc WHERE fc.video_id=v.id AND fc.category_id IN (:categories))");
                p.put("categories", ids);
            }
        }

        String displayTitleNorm = "lower(replace(COALESCE(NULLIF(o.custom_title,''), v.title), chr(8205), ''))";
        String programmeNorm = "lower(replace(o.programme_name, chr(8205), ''))";
        String channelNorm = "lower(replace(v.channel_title, chr(8205), ''))";

        String scoreExpr = "GREATEST("
            + "word_similarity(:qLower, " + displayTitleNorm + "), "
            + "word_similarity(:qLower, " + programmeNorm + "), "
            + "word_similarity(:qLower, " + channelNorm + "), "
            + "similarity(:qLower, " + displayTitleNorm + ")"
            + ")";

        StringBuilder matchCond = new StringBuilder();
        matchCond.append("(").append(scoreExpr).append(" >= 0.24");
        int stemIdx = 0;
        for (String stem : fuzzyTokens) {
            if (stemIdx >= 10) break;
            String key = "fs_" + stemIdx++;
            p.put(key, YouTubeSearchHelper.toContainsLike(YouTubeSearchHelper.stripZeroWidth(stem)));
            matchCond.append(" OR ").append(displayTitleNorm).append(" ILIKE :").append(key).append(" ESCAPE '\\'")
                .append(" OR ").append(programmeNorm).append(" ILIKE :").append(key).append(" ESCAPE '\\'")
                .append(" OR lower(replace(v.description, chr(8205), '')) ILIKE :").append(key).append(" ESCAPE '\\'")
                .append(" OR EXISTS (SELECT 1 FROM youtube_playlist_videos fpv JOIN youtube_playlists fp ON fp.id=fpv.playlist_id WHERE fpv.video_id=v.id AND lower(replace(fp.title, chr(8205), '')) ILIKE :").append(key).append(" ESCAPE '\\')");
        }
        matchCond.append(")");
        where.append(" AND ").append(matchCond);

        StringBuilder stemRank = new StringBuilder("0");
        if (!fuzzyTokens.isEmpty()) {
            String firstKey = "fs_0";
            stemRank = new StringBuilder("CASE WHEN " + displayTitleNorm + " ILIKE :" + firstKey + " ESCAPE '\\' THEN 1.0 ELSE 0.0 END");
        }

        String sql = "SELECT " + fields + joins
            + " WHERE " + where
            + " ORDER BY (" + scoreExpr + " + " + stemRank + ") DESC, v.youtube_view_count DESC NULLS LAST, v.published_at DESC NULLS LAST, v.id"
            + " LIMIT :limit";
        return named.query(sql, p, (r, n) -> video(r));
    }
    public PlaylistDetail playlistDetail(String playlistId, int page, int size) {
        if (playlistId == null || playlistId.isBlank() || playlistId.length() > 120) {
            throw bad("YOUTUBE_PLAYLIST_INVALID", "Playlist identifier is invalid.");
        }
        Playlist playlist = jdbc.query(
            "SELECT p.*,(SELECT count(*) FROM youtube_playlist_videos pv JOIN youtube_videos v ON v.id=pv.video_id JOIN youtube_video_overrides o ON o.video_id=v.id WHERE pv.playlist_id=p.id AND "+PUBLIC+") AS video_count FROM youtube_playlists p JOIN youtube_channels c ON c.id=p.channel_id WHERE p.id=? AND c.enabled AND c.public_visible AND p.metadata_checked_at>now()-interval '29 days'",
            (r, n) -> new Playlist(r.getString("id"), r.getString("channel_id"), r.getString("title"), r.getString("description"), thumbnail(parse(r.getString("thumbnails"))), r.getLong("video_count")),
            playlistId
        ).stream().findFirst().orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "YOUTUBE_PLAYLIST_NOT_FOUND", "Playlist was not found."));
        int safePage = Math.max(0, Math.min(1000, page));
        int safeSize = Math.max(1, Math.min(50, size));
        String fields = "v.*,c.thumbnail_url AS channel_thumbnail_url,COALESCE(NULLIF(o.custom_title,''),v.title) AS display_title,COALESCE(o.custom_description,v.description) AS display_description,o.published,o.hidden,o.featured,o.featured_order,o.programme_id,o.programme_name,o.video_type,CASE WHEN v.made_for_kids=false THEN w.view_count ELSE NULL END AS site_views" + categoryField();
        List<Video> items = jdbc.query(
            "SELECT " + fields + " FROM youtube_playlist_videos pv JOIN youtube_videos v ON v.id=pv.video_id JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id LEFT JOIN watch_video_view_totals w ON w.youtube_video_id=v.id WHERE pv.playlist_id=? AND " + PUBLIC + " ORDER BY pv.position ASC, v.published_at DESC NULLS LAST, v.id LIMIT ? OFFSET ?",
            (r, n) -> video(r),
            playlistId, safeSize, (long) safePage * safeSize
        );
        long total = playlist.videoCount();
        return new PlaylistDetail(playlist, items, total, safePage, safeSize, (total + safeSize - 1) / safeSize);
    }

    public ShortsPage shortsFeed(String cursor, String sort, int size) {
        int safeSize = Math.max(1, Math.min(30, size));
        boolean byViews = "views".equalsIgnoreCase(empty(sort));
        Map<String, Object> p = new LinkedHashMap<>();
        StringBuilder where = new StringBuilder(PUBLIC + " AND o.video_type='Short' AND v.embeddable");
        long total = jdbc.queryForObject(
            "SELECT count(*) FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id WHERE " + where,
            Long.class
        );
        if (cursor != null && !cursor.isBlank()) {
            String[] parts = cursor.split("\\|", 2);
            if (parts.length == 2 && parts[1].matches("[A-Za-z0-9_-]{11}")) {
                if (byViews) {
                    try {
                        long vCount = Long.parseLong(parts[0]);
                        p.put("cv", vCount);
                        p.put("cid", parts[1]);
                        where.append(" AND (COALESCE(v.youtube_view_count,0) < :cv OR (COALESCE(v.youtube_view_count,0) = :cv AND v.id > :cid))");
                    } catch (NumberFormatException ignored) {}
                } else {
                    try {
                        long rawMs = Long.parseLong(parts[0]);
                        if (rawMs >= 0L && rawMs <= 7_258_118_400_000L) {
                            Instant ts = Instant.ofEpochMilli(rawMs);
                            p.put("cts", Timestamp.from(ts));
                            p.put("cid", parts[1]);
                            where.append(" AND (COALESCE(v.published_at, to_timestamp(0)) < :cts OR (COALESCE(v.published_at, to_timestamp(0)) = :cts AND v.id > :cid))");
                        }
                    } catch (IllegalArgumentException | java.time.DateTimeException ignored) {}
                }
            }
        }
        p.put("limit", safeSize + 1);
        String order = byViews
            ? "COALESCE(v.youtube_view_count,0) DESC, v.id ASC"
            : "COALESCE(v.published_at, to_timestamp(0)) DESC, v.id ASC";
        String fields = "v.*,c.thumbnail_url AS channel_thumbnail_url,COALESCE(NULLIF(o.custom_title,''),v.title) AS display_title,COALESCE(o.custom_description,v.description) AS display_description,o.published,o.hidden,o.featured,o.featured_order,o.programme_id,o.programme_name,o.video_type,CASE WHEN v.made_for_kids=false THEN w.view_count ELSE NULL END AS site_views" + categoryField();
        List<Video> rows = named.query(
            "SELECT " + fields + " FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id LEFT JOIN watch_video_view_totals w ON w.youtube_video_id=v.id WHERE " + where + " ORDER BY " + order + " LIMIT :limit",
            p, (r, n) -> video(r)
        );
        boolean hasMore = rows.size() > safeSize;
        List<Video> items = hasMore ? rows.subList(0, safeSize) : rows;
        String nextCursor = null;
        if (hasMore && !items.isEmpty()) {
            Video last = items.getLast();
            if (byViews) {
                nextCursor = (last.youtubeViews() == null ? 0L : last.youtubeViews()) + "|" + last.id();
            } else {
                long ms = last.publishedAt() == null ? 0L : last.publishedAt().toEpochMilli();
                nextCursor = ms + "|" + last.id();
            }
        }
        return new ShortsPage(items, nextCursor, hasMore, total);
    }
    public Video video(String id,boolean admin) {
        String sql="SELECT v.*,c.thumbnail_url AS channel_thumbnail_url,COALESCE(NULLIF(o.custom_title,''),v.title) AS display_title,COALESCE(o.custom_description,v.description) AS display_description,o.published,o.hidden,o.featured,o.featured_order,o.programme_id,o.programme_name,o.video_type,CASE WHEN v.made_for_kids=false THEN w.view_count ELSE NULL END AS site_views"+categoryField()+" FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id LEFT JOIN watch_video_view_totals w ON w.youtube_video_id=v.id WHERE v.id=?"+(admin?"":" AND "+PUBLIC);
        return jdbc.query(sql,(r,n)->video(r),id).stream().findFirst().orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"YOUTUBE_VIDEO_NOT_FOUND","This video is not available on A Plus TV."));
    }
    public boolean trackable(String id) {return jdbc.queryForObject("SELECT count(*) FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id WHERE v.id=? AND v.made_for_kids=false AND "+PUBLIC,Long.class,id)>0;}
    public List<String> trackableIds(List<String> ids) {if(ids.isEmpty())return List.of();return named.queryForList("SELECT v.id FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id WHERE v.id IN (:ids) AND v.made_for_kids=false AND "+PUBLIC,Map.of("ids",ids),String.class);}
    public List<Playlist> playlists(boolean admin) {
        return jdbc.query("SELECT p.*,(SELECT count(*) FROM youtube_playlist_videos pv JOIN youtube_videos v ON v.id=pv.video_id JOIN youtube_video_overrides o ON o.video_id=v.id WHERE pv.playlist_id=p.id"+(admin?"":" AND "+PUBLIC)+") AS video_count FROM youtube_playlists p JOIN youtube_channels c ON c.id=p.channel_id"+(admin?"":" WHERE c.enabled AND c.public_visible AND p.metadata_checked_at>now()-interval '29 days'")+" ORDER BY p.title",(r,n)->new Playlist(r.getString("id"),r.getString("channel_id"),r.getString("title"),r.getString("description"),thumbnail(parse(r.getString("thumbnails"))),r.getLong("video_count")));
    }

    private Video video(ResultSet r) throws SQLException {
        String id=r.getString("id");JsonNode thumbs=parse(r.getString("thumbnails"));Map<String,Thumbnail> thumbnails=new LinkedHashMap<>();
        thumbs.fields().forEachRemaining(entry->thumbnails.put(entry.getKey(),new Thumbnail(entry.getValue().path("url").asText(),entry.getValue().path("width").asInt(),entry.getValue().path("height").asInt())));
        List<String> tags=new ArrayList<>();parse(r.getString("tags")).forEach(tag->tags.add(tag.asText()));
        List<Category> categories=new ArrayList<>();parse(r.getString("categories")).forEach(c->categories.add(new Category(c.path("id").asText(),c.path("name").asText())));
        long siteLikes = 0L;
        long siteComments = 0L;
        try {
            siteLikes = r.getLong("site_like_count");
            siteComments = r.getLong("site_comment_count");
        } catch (SQLException ignored) {}
        return new Video(id,r.getString("display_title"),r.getString("display_description"),"https://www.youtube.com/watch?v="+id,thumbnail(thumbs),thumbnails,r.getString("channel_id"),r.getString("channel_title"),r.getString("channel_thumbnail_url"),instant(r,"published_at"),r.getLong("duration_seconds"),r.getObject("youtube_view_count",Long.class),r.getObject("site_views",Long.class),tags,r.getBoolean("embeddable"),r.getObject("made_for_kids",Boolean.class),r.getObject("captions_available",Boolean.class),r.getString("availability"),r.getString("video_type"),r.getString("programme_id"),r.getString("programme_name"),r.getBoolean("featured"),r.getInt("featured_order"),r.getBoolean("published"),r.getBoolean("hidden"),categories,instant(r,"metadata_checked_at"),r.getString("custom_title"),r.getString("custom_description"),siteLikes,siteComments);
    }
    private String categoryField(){return ",o.custom_title,o.custom_description,COALESCE((SELECT jsonb_agg(jsonb_build_object('id',vc.category_id,'name',vc.category_name) ORDER BY vc.category_name) FROM youtube_video_categories vc WHERE vc.video_id=v.id),'[]'::jsonb) AS categories";}
    private Channel channel(ResultSet r)throws SQLException{return new Channel(r.getString("id"),r.getString("name"),r.getString("handle"),r.getString("thumbnail_url"),r.getString("uploads_playlist_id"),r.getObject("api_configuration_id",UUID.class),r.getBoolean("enabled"),r.getBoolean("public_visible"),r.getBoolean("auto_publish"),r.getString("default_category_id"),r.getString("default_category_name"),r.getBoolean("initial_import_complete"),instant(r,"last_new_sync_at"),instant(r,"last_metadata_sync_at"),instant(r,"last_availability_sync_at"));}
    static Instant instant(ResultSet r,String field)throws SQLException{Timestamp value=r.getTimestamp(field);return value==null?null:value.toInstant();}
    static String empty(String value){return value==null?"":value;}
    static JsonNode parse(String value){try{return JSON.readTree(value==null?"{}":value);}catch(JsonProcessingException e){throw new IllegalStateException("Stored YouTube JSON is invalid");}}
    static String json(Object value){try{return JSON.writeValueAsString(value);}catch(JsonProcessingException e){throw new IllegalArgumentException("Invalid YouTube metadata");}}
    static String thumbnail(JsonNode value){for(String size:List.of("maxres","standard","high","medium","default")){String url=value.path(size).path("url").asText("");if(url.startsWith("https://"))return url;}return "";}
    static LocalDate date(String value){try{return LocalDate.parse(value);}catch(Exception e){throw bad("YOUTUBE_DATE_INVALID","Use a valid date.");}}
    static ApiException bad(String code,String message){return new ApiException(HttpStatus.BAD_REQUEST,code,message);}
}
