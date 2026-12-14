package lk.apluskids.platform.common;
import java.io.*;
import javax.imageio.*;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;
public final class ImageUploadValidation {
 private ImageUploadValidation(){}
 public static void validate(MultipartFile file,String type) {
  try {
   int width,height;
   if("image/webp".equals(type)) {
    byte[] h;try(var input=file.getInputStream()){h=input.readNBytes(30);}
    if(h.length<30||!ascii(h,0,4).equals("RIFF")||!ascii(h,8,4).equals("WEBP"))throw new IOException();
    String chunk=ascii(h,12,4);
    if(chunk.equals("VP8X")){width=1+little(h,24,3);height=1+little(h,27,3);}
    else if(chunk.equals("VP8L")&&(h[20]&255)==47){int bits=little(h,21,4);width=1+(bits&16383);height=1+((bits>>>14)&16383);}
    else if(chunk.equals("VP8 ")&&(h[23]&255)==157&&(h[24]&255)==1&&(h[25]&255)==42){width=little(h,26,2)&16383;height=little(h,28,2)&16383;}
    else throw new IOException();
   } else try(var input=ImageIO.createImageInputStream(file.getInputStream())) {
    var readers=ImageIO.getImageReaders(input);if(!readers.hasNext())throw new IOException();var reader=readers.next();
    try {reader.setInput(input);String format=reader.getFormatName().toLowerCase(java.util.Locale.ROOT);
     if(!(type.equals("image/jpeg")&&format.equals("jpeg")||type.equals("image/png")&&format.equals("png")||type.equals("image/gif")&&format.equals("gif")))throw new IOException();
     width=reader.getWidth(0);height=reader.getHeight(0);
    }finally{reader.dispose();}
   }
   if(width<1||height<1||width>16000||height>16000||(long)width*height>16000000)throw new IOException();
  } catch(IOException|RuntimeException failure){throw new ApiException(HttpStatus.BAD_REQUEST,"IMAGE_INVALID","Choose a valid image no larger than 16 million pixels.");}
 }
 private static String ascii(byte[] bytes,int offset,int length){return new String(bytes,offset,length,java.nio.charset.StandardCharsets.US_ASCII);}
 private static int little(byte[] bytes,int offset,int length){int value=0;for(int i=0;i<length;i++)value|=(bytes[offset+i]&255)<<(8*i);return value;}
}
