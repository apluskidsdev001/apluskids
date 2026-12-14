package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import static lk.apluskids.platform.youtube.YouTubeStore.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.ZoneId;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class YouTubeJobs {
    private final JdbcTemplate jdbc;
    public YouTubeJobs(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    public UUID enqueue(String channel,String mode,String video) {
        UUID id=UUID.randomUUID();
        List<UUID> added=jdbc.query("INSERT INTO youtube_sync_jobs(id,channel_id,mode,video_id) SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM youtube_sync_jobs WHERE channel_id=? AND mode=? AND COALESCE(video_id,'')=COALESCE(?,'') AND status IN ('QUEUED','RUNNING','RETRY')) ON CONFLICT DO NOTHING RETURNING id",(r,n)->r.getObject(1,UUID.class),id,channel,mode,video,channel,mode,video);
        if(!added.isEmpty())return id;
        return jdbc.queryForObject("SELECT id FROM youtube_sync_jobs WHERE channel_id=? AND mode=? AND COALESCE(video_id,'')=COALESCE(?,'') ORDER BY created_at DESC LIMIT 1",UUID.class,channel,mode,video);
    }
    public ClaimedJob claim(UUID worker) {
        try{return jdbc.query("""
            UPDATE youtube_sync_jobs SET status='RUNNING',worker_id=?,lease_until=now()+interval '90 seconds',started_at=COALESCE(started_at,now())
            WHERE id=(SELECT candidate.id FROM youtube_sync_jobs candidate WHERE ((candidate.status IN ('QUEUED','RETRY') AND candidate.next_attempt_at<=now()) OR (candidate.status='RUNNING' AND candidate.lease_until<now())) AND NOT EXISTS(SELECT 1 FROM youtube_sync_jobs busy WHERE busy.channel_id=candidate.channel_id AND busy.id<>candidate.id AND busy.status IN ('RUNNING','RETRY')) ORDER BY candidate.created_at FOR UPDATE SKIP LOCKED LIMIT 1)
            RETURNING *
            """,(r,n)->new ClaimedJob(r.getObject("id",UUID.class),r.getString("channel_id"),r.getString("mode"),r.getString("video_id"),r.getString("cursor"),r.getInt("attempts"),instant(r,"created_at"),worker),worker).stream().findFirst().orElse(null);}catch(org.springframework.dao.DuplicateKeyException concurrentClaim){return null;}
    }
    // Called under the same transaction as metadata and the next cursor. A stale worker cannot commit after takeover.
    public boolean owns(ClaimedJob job) {return !jdbc.queryForList("SELECT id FROM youtube_sync_jobs WHERE id=? AND worker_id=? AND status='RUNNING' FOR UPDATE",UUID.class,job.id(),job.workerId()).isEmpty();}
    public void apiUnit(ClaimedJob job) {jdbc.update("UPDATE youtube_sync_jobs SET api_units=api_units+1 WHERE id=? AND worker_id=?",job.id(),job.workerId());}
    public void advance(ClaimedJob job,Object cursor,Batch batch,boolean finished) {
        jdbc.update("UPDATE youtube_sync_jobs SET cursor=CAST(? AS jsonb),status=?,attempts=0,imported_count=imported_count+?,updated_count=updated_count+?,unavailable_count=unavailable_count+?,last_error_code=NULL,last_error_message=NULL,next_attempt_at=now(),lease_until=NULL,worker_id=NULL,finished_at=CASE WHEN ? THEN now() ELSE NULL END WHERE id=? AND worker_id=?",json(cursor),finished?"SUCCEEDED":"QUEUED",batch.imported(),batch.updated(),batch.unavailable(),finished,job.id(),job.workerId());
        if(finished){
            String field=switch(job.mode()){case "HISTORY","NEW"->"last_new_sync_at";case "METADATA"->"last_metadata_sync_at";case "AVAILABILITY","PLAYLISTS"->"last_availability_sync_at";default->"";};
            if(!field.isBlank())jdbc.update("UPDATE youtube_channels SET "+field+"=now()"+("HISTORY".equals(job.mode())?",initial_import_complete=true":"")+",updated_at=now() WHERE id=?",job.channelId());
            log(job.id(),"SUCCEEDED","Synchronization completed.");
        }
    }
    @Transactional
    public void fail(ClaimedJob job,String code,String message,boolean retry,Instant next) {
        int changed=jdbc.update("UPDATE youtube_sync_jobs SET status=?,attempts=attempts+1,last_error_code=?,last_error_message=?,next_attempt_at=?,lease_until=NULL,worker_id=NULL,finished_at=CASE WHEN ? THEN NULL ELSE now() END WHERE id=? AND worker_id=? AND status='RUNNING'",retry?"RETRY":"FAILED",code,message,Timestamp.from(next),retry,job.id(),job.workerId());
        if(changed>0)log(job.id(),retry?"RETRY":"FAILED",message);
    }
    public void retry(UUID id) {
        int changed=jdbc.update("UPDATE youtube_sync_jobs j SET status='QUEUED',attempts=0,last_error_code=NULL,last_error_message=NULL,next_attempt_at=now(),finished_at=NULL WHERE id=? AND status='FAILED' AND NOT EXISTS(SELECT 1 FROM youtube_sync_jobs other WHERE other.channel_id=j.channel_id AND other.status IN ('QUEUED','RUNNING','RETRY'))",id);
        if(changed==0)throw bad("YOUTUBE_JOB_NOT_RETRYABLE","Only a failed job without another active channel job can be retried.");
    }
    private void log(UUID id,String status,String message) {jdbc.update("INSERT INTO youtube_sync_logs(job_id,channel_id,status,imported_count,updated_count,unavailable_count,api_units,duration_ms,message) SELECT id,channel_id,?,imported_count,updated_count,unavailable_count,api_units,GREATEST(0,extract(epoch FROM (COALESCE(finished_at,now())-COALESCE(started_at,created_at)))*1000)::bigint,? FROM youtube_sync_jobs WHERE id=?",status,message,id);}
    public Page<Job> jobs(int page,int size,boolean activeOnly) {
        page=Math.max(0,page);size=Math.max(1,Math.min(100,size));String where=activeOnly?" WHERE j.status IN ('QUEUED','RUNNING','RETRY')":"";
        long total=jdbc.queryForObject("SELECT count(*) FROM youtube_sync_jobs j"+where,Long.class);
        List<Job> items=jdbc.query("SELECT j.*,c.name AS channel_name,COALESCE(j.cursor->>'phase','uploads') AS phase,GREATEST(0,extract(epoch FROM (COALESCE(j.finished_at,now())-COALESCE(j.started_at,j.created_at)))*1000)::bigint AS duration_ms FROM youtube_sync_jobs j JOIN youtube_channels c ON c.id=j.channel_id"+where+" ORDER BY j.created_at DESC LIMIT ? OFFSET ?",(r,n)->job(r),size,(long)page*size);
        return new Page<>(items,total,page,size,(total+size-1)/size,true);
    }
    public Page<Log> logs(int page,int size) {
        page=Math.max(0,page);size=Math.max(1,Math.min(100,size));long total=jdbc.queryForObject("SELECT count(*) FROM youtube_sync_logs",Long.class);
        List<Log> items=jdbc.query("SELECT * FROM youtube_sync_logs ORDER BY created_at DESC LIMIT ? OFFSET ?",(r,n)->new Log(r.getLong("id"),r.getObject("job_id",UUID.class),r.getString("channel_id"),r.getString("status"),r.getInt("imported_count"),r.getInt("updated_count"),r.getInt("unavailable_count"),r.getInt("api_units"),r.getLong("duration_ms"),r.getString("message"),instant(r,"created_at")),size,(long)page*size);
        return new Page<>(items,total,page,size,(total+size-1)/size,true);
    }
    long count(String where) {return jdbc.queryForObject("SELECT count(*) FROM youtube_videos v JOIN youtube_channels c ON c.id=v.channel_id JOIN youtube_video_overrides o ON o.video_id=v.id WHERE "+where,Long.class);}
    public long failedCount() {return jdbc.queryForObject("SELECT count(*) FROM youtube_sync_jobs WHERE status='FAILED'",Long.class);}
    public long quotaToday() {Long value=jdbc.queryForObject("SELECT COALESCE(sum(units),0) FROM youtube_quota_usage WHERE quota_day=?",Long.class,LocalDate.now(ZoneId.of("America/Los_Angeles")));return value==null?0:value;}
    public Instant lastSuccess() {return jdbc.queryForObject("SELECT max(finished_at) FROM youtube_sync_jobs WHERE status='SUCCEEDED'",(r,n)->instant(r,"max"));}
    private Job job(ResultSet r)throws SQLException{return new Job(r.getObject("id",UUID.class),r.getString("channel_id"),r.getString("channel_name"),r.getString("mode"),r.getString("status"),r.getString("phase"),r.getInt("imported_count"),r.getInt("updated_count"),r.getInt("unavailable_count"),r.getInt("api_units"),r.getInt("attempts"),r.getString("last_error_message"),instant(r,"created_at"),instant(r,"started_at"),instant(r,"finished_at"),instant(r,"next_attempt_at"),r.getLong("duration_ms"));}
}
