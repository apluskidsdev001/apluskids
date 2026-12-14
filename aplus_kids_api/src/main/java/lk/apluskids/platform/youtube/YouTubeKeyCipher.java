package lk.apluskids.platform.youtube;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class YouTubeKeyCipher {
    private final byte[] key;
    private final SecureRandom random = new SecureRandom();
    public YouTubeKeyCipher(@Value("${aplus.youtube.encryption-key:}") String encoded) {
        byte[] decoded;
        try { decoded = Base64.getDecoder().decode(encoded.trim()); } catch (IllegalArgumentException error) { decoded = new byte[0]; }
        key = decoded.length == 32 ? decoded : new byte[0];
    }
    public boolean configured() { return key.length == 32; }
    public String encrypt(String value) {
        requireKey();
        byte[] nonce = new byte[12]; random.nextBytes(nonce);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            cipher.updateAAD("aplus-youtube-key-v1".getBytes(StandardCharsets.UTF_8));
            return "v1." + Base64.getEncoder().encodeToString(nonce) + "." + Base64.getEncoder().encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException error) { throw unavailable(); }
    }
    public String decrypt(String encoded) {
        requireKey();
        try {
            String[] parts = encoded.split("\\.", -1);
            if (parts.length != 3 || !"v1".equals(parts[0])) throw new IllegalArgumentException();
            byte[] nonce = Base64.getDecoder().decode(parts[1]);
            if (nonce.length != 12) throw new IllegalArgumentException();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            cipher.updateAAD("aplus-youtube-key-v1".getBytes(StandardCharsets.UTF_8));
            return new String(cipher.doFinal(Base64.getDecoder().decode(parts[2])), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException error) { throw unavailable(); }
    }
    private void requireKey() { if (!configured()) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "YOUTUBE_MASTER_KEY_MISSING", "Configure the backend YouTube encryption key before managing API credentials."); }
    private ApiException unavailable() { return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "YOUTUBE_KEY_UNAVAILABLE", "The saved YouTube credential could not be accessed. Check the backend encryption key."); }
}
