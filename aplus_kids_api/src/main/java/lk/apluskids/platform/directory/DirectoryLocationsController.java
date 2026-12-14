package lk.apluskids.platform.directory;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

/** Public catalogue only; no people, addresses, or audience counts. */
@RestController
@RequestMapping("/api/v1/locations")
public class DirectoryLocationsController {
    private final DirectorySupport db;private final DirectoryQueries queries;
    public DirectoryLocationsController(DirectorySupport db,DirectoryQueries queries){this.db=db;this.queries=queries;}
    @GetMapping public Object catalogue(){return Map.of("provinces",db.rows("SELECT code,name FROM directory_areas WHERE kind='PROVINCE' ORDER BY name"),"districts",db.rows("SELECT code,name,province_code FROM directory_areas WHERE kind='DISTRICT' ORDER BY name"));}
    @GetMapping("/places") public Object places(@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="") String district,@RequestParam(defaultValue="") String province){return queries.places(search,district,province);}
}
