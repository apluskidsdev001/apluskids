package lk.apluskids.platform.youtube;

import jakarta.annotation.PreDestroy;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Profile("!bootstrap")
@ConditionalOnProperty(prefix="aplus.background-work",name="enabled",havingValue="true",matchIfMissing=true)
public class YouTubeSyncScheduler {
    private final YouTubeSyncWorker worker;private final YouTubeCatalogWriter writer;
    private final ExecutorService pool=Executors.newFixedThreadPool(2,Thread.ofPlatform().daemon().name("youtube-sync-",0).factory());
    private final AtomicBoolean[] busy={new AtomicBoolean(),new AtomicBoolean()};
    public YouTubeSyncScheduler(YouTubeSyncWorker worker,YouTubeCatalogWriter writer){this.worker=worker;this.writer=writer;}
    @Scheduled(fixedDelay=5000,initialDelay=15000)
    public void dispatch(){for(AtomicBoolean slot:busy)if(slot.compareAndSet(false,true))pool.submit(()->{try{worker.tick();}finally{slot.set(false);}});}
    @Scheduled(fixedDelay=30000,initialDelay=15000)
    public void schedule(){worker.scheduleDue();}
    @Scheduled(fixedDelay=3600000,initialDelay=60000)
    public void retention(){writer.purgeExpiredMetadata();}
    @PreDestroy public void close(){pool.shutdownNow();}
}
