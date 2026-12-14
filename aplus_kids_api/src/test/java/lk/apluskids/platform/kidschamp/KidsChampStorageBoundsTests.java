package lk.apluskids.platform.kidschamp;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;
import java.nio.file.*;
import java.io.ByteArrayOutputStream;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import static org.junit.jupiter.api.Assertions.*;
class KidsChampStorageBoundsTests {
 @TempDir Path root;
 @Test void rejectsInvalidImageAndCleansFile() throws Exception {
  var storage=new KidsChampStorage(root.toString());
  assertThrows(RuntimeException.class,()->storage.store(new MockMultipartFile("photo","invalid.png","image/png",new byte[]{1,2,3})));
  try(var files=Files.list(root)){assertEquals(0,files.count());}
 }
 @Test void storesValidImage() throws Exception {
  var storage=new KidsChampStorage(root.toString());
  var bytes=new ByteArrayOutputStream();ImageIO.write(new BufferedImage(4,4,BufferedImage.TYPE_INT_RGB),"png",bytes);
  assertNotNull(storage.store(new MockMultipartFile("photo","art.png","image/png",bytes.toByteArray())));
  try(var files=Files.list(root)){assertEquals(1,files.count());}
 }
 @Test void rejectsInsufficientCapacityBeforeWriting() throws Exception {
  var storage=new KidsChampStorage(root.toString());ReflectionTestUtils.setField(storage,"minimumFreeBytes",Long.MAX_VALUE-52428800L);
  assertThrows(RuntimeException.class,()->storage.store(new MockMultipartFile("photo","art.png","image/png",new byte[]{1})));
  try(var files=Files.list(root)){assertEquals(0,files.count());}
 }
}
