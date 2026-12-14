package lk.apluskids.platform.kidschamp;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class KidsChampCsvSanitizerTests {

    @Test
    void neutralizesFormulaPrefixesAcrossSingleAndMultilineCells() {
        assertEquals("\"'=CMD()\"", KidsChampAdminService.csv("=CMD()"));
        assertEquals("\"'  +1+2\"", KidsChampAdminService.csv("  +1+2"));
        assertEquals("\"'-SUM(A1:A2)\"", KidsChampAdminService.csv("-SUM(A1:A2)"));
        assertEquals("\"'@HYPERLINK(\"\"x\"\")\"", KidsChampAdminService.csv("@HYPERLINK(\"x\")"));
        assertEquals("\"'|calc\"", KidsChampAdminService.csv("|calc"));
        assertEquals("\"'\t=1\"", KidsChampAdminService.csv("\t=1"));
        // Multiline formula injection on line 2 must also be prefixed
        assertEquals("\"Safe name\n'=CMD('calc')\"", KidsChampAdminService.csv("Safe name\n=CMD('calc')"));
        assertEquals("\"Safe\n'  +2+2\n'-3\"", KidsChampAdminService.csv("Safe\r\n  +2+2\r-3"));
        assertEquals("\"Normal Child\"", KidsChampAdminService.csv("Normal Child"));
        assertEquals("", KidsChampAdminService.csv(null));
    }
}
