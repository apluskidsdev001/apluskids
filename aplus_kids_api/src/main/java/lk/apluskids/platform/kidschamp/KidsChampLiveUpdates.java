package lk.apluskids.platform.kidschamp;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Component
class KidsChampLiveUpdates {
    @org.springframework.beans.factory.annotation.Value("${aplus.sse.max-connections:200}")
    private int maxConnections = 200;
    @org.springframework.beans.factory.annotation.Value("${aplus.sse.max-admin-connections:50}")
    private int maxAdminConnections = 50;
    @org.springframework.beans.factory.annotation.Value("${aplus.sse.lifetime-ms:300000}")
    private long lifetimeMs = 300000;
    @org.springframework.beans.factory.annotation.Value("${aplus.sse.max-per-client:6}")
    private int maxPerClient = 6;
    private final java.util.Map<SseEmitter, String> owners = new java.util.HashMap<>();
    private final java.util.Map<SseEmitter, Long> deadlines = new java.util.HashMap<>();
    private final CopyOnWriteArrayList<SseEmitter> publicClients=new CopyOnWriteArrayList<>();
    private final CopyOnWriteArrayList<SseEmitter> adminClients=new CopyOnWriteArrayList<>();

    SseEmitter connectPublic(String client){return connect(publicClients,false,client);}
    SseEmitter connectAdmin(){return connect(adminClients,true,null);}

    private synchronized SseEmitter connect(CopyOnWriteArrayList<SseEmitter> clients,boolean admin,String client){
        if (!admin && owners.values().stream().filter(java.util.Objects.requireNonNull(client)::equals).count() >= Math.max(1, maxPerClient)) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "Too many event connections for this client.");
        }
        int poolCap = admin ? Math.max(1, maxAdminConnections) : Math.max(1, maxConnections);
        if (clients.size() >= poolCap) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "Event connection limit reached; retry shortly.");
        }
        SseEmitter emitter=new SseEmitter(Math.max(1000L, lifetimeMs));clients.add(emitter);
        if (!admin) owners.put(emitter,client);
        deadlines.put(emitter,System.nanoTime()+java.util.concurrent.TimeUnit.MILLISECONDS.toNanos(Math.max(1000L,lifetimeMs)));
        emitter.onCompletion(()->removeAndComplete(clients,emitter));emitter.onTimeout(()->removeAndComplete(clients,emitter));
        emitter.onError(exception->removeAndComplete(clients,emitter));
        Object connected=admin?new Update("CONNECTED","SYSTEM",new UUID(0,0),Instant.now()):new PublicUpdate("REFRESH",Instant.now());
        try{emitter.send(SseEmitter.event().name("connected").data(connected));}
        catch(IOException|RuntimeException exception){removeAndComplete(clients,emitter);}
        return emitter;
    }

    void publish(String action,String entityType,UUID entityId){
        Update update=new Update(action,entityType,entityId,Instant.now());
        send(adminClients,update);
        send(publicClients,new PublicUpdate("REFRESH",update.occurredAt()));
    }

    private void send(CopyOnWriteArrayList<SseEmitter> clients,Object update){
        for(SseEmitter emitter:clients)try{emitter.send(SseEmitter.event().name("update").data(update));}
        catch(IOException|RuntimeException exception){removeAndComplete(clients,emitter);}
    }

    private synchronized void removeAndComplete(CopyOnWriteArrayList<SseEmitter> clients,SseEmitter emitter){
        if (!clients.remove(emitter)) return;
        owners.remove(emitter);deadlines.remove(emitter);
        try{emitter.complete();}catch(RuntimeException ignored){}
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelayString="${aplus.sse.heartbeat-ms:15000}")
    void heartbeat(){
        for (var clients : java.util.List.of(publicClients,adminClients)) {
            for (SseEmitter emitter : clients) {
                Long deadline;
                synchronized(this){deadline=deadlines.get(emitter);}
                if(deadline==null) continue;
                if(System.nanoTime()-deadline>=0){removeAndComplete(clients,emitter);continue;}
                try{emitter.send(SseEmitter.event().comment("heartbeat"));}
                catch(IOException|RuntimeException exception){removeAndComplete(clients,emitter);}
            }
        }
    }

    record Update(String action,String entityType,UUID entityId,Instant occurredAt){}
    record PublicUpdate(String signal,Instant occurredAt){}
}
