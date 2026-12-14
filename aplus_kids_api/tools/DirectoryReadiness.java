/* Read-only production query smoke check; prints aggregate counts and timings, never contact values. */
import java.util.*;
import lk.apluskids.platform.directory.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

public class DirectoryReadiness {
    public static void main(String[] args)throws Exception{
        var database=DirectoryDatabase.config();
        try(var connection=database.connect()){
            connection.setReadOnly(true);
            var jdbc=new JdbcTemplate(new SingleConnectionDataSource(connection,true));jdbc.setQueryTimeout(30);
            var queries=new DirectoryQueries(new DirectorySupport(jdbc));var filters=Map.<String,Object>of("source","IMPORTED");
            long started=System.nanoTime();var records=queries.records(Map.of("filters",filters,"size",2));
            System.out.println("Imported records: "+records.get("total")+"; first-page query: "+millis(started)+" ms");
            started=System.nanoTime();var analytics=queries.analytics(filters);
            System.out.println("Aggregate summary: "+analytics.get("summary")+"; analytics query: "+millis(started)+" ms");
            started=System.nanoTime();var shared=queries.shared(Map.of("filters",filters,"field","phone"));
            System.out.println("Shared phone groups: "+shared.get("total")+"; grouped query: "+millis(started)+" ms");
            started=System.nanoTime();var candidates=queries.candidates(Map.of("filters",filters));
            System.out.println("Candidate page rows: "+candidates.size()+"; candidate query: "+millis(started)+" ms");
            System.out.println("Read-only directory checks passed.");
        }
    }
    static long millis(long started){return (System.nanoTime()-started)/1_000_000;}
}
